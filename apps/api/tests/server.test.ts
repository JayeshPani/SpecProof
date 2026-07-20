import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';

import {
  handleNodeRequest,
  registerGracefulShutdown,
  startApiServer,
  writeResponse,
} from '../src/server.js';

class FakeServerResponse extends EventEmitter {
  statusCode = 0;
  headersSent = false;
  writableEnded = false;
  destroyed = false;
  readonly headers = new Map<string, string | number | readonly string[]>();
  readonly chunks: Buffer[] = [];
  writeResult = true;
  writeError: Error | undefined;

  setHeader(name: string, value: string | number | readonly string[]) {
    this.headers.set(name.toLowerCase(), value);
    return this;
  }

  write(chunk: Uint8Array | string) {
    if (this.writeError) throw this.writeError;
    this.headersSent = true;
    this.chunks.push(Buffer.from(chunk));
    return this.writeResult;
  }

  end(chunk?: Uint8Array | string) {
    if (chunk !== undefined) this.chunks.push(Buffer.from(chunk));
    this.headersSent = true;
    this.writableEnded = true;
    return this;
  }

  destroy() {
    this.destroyed = true;
    this.emit('close');
    return this;
  }

  bodyText() {
    return Buffer.concat(this.chunks).toString('utf8');
  }
}

function responseTarget(fake = new FakeServerResponse()) {
  return fake as unknown as ServerResponse;
}

function incomingRequest(requestId?: string) {
  return {
    method: 'GET',
    url: '/health/live',
    headers: requestId === undefined ? {} : { 'x-request-id': requestId },
  } as unknown as IncomingMessage;
}

describe('API server lifecycle', () => {
  it('binds the configured Render host and port', async () => {
    const serverEvents = new EventEmitter();
    const once = vi.spyOn(serverEvents, 'once');
    const listen = vi.fn((_port, _host, callback: () => void) => callback());
    const server = Object.assign(serverEvents, { listen });
    await startApiServer(server, { host: '0.0.0.0', port: 10000 });
    expect(listen).toHaveBeenCalledWith(10000, '0.0.0.0', expect.any(Function));
    expect(once).toHaveBeenCalledWith('error', expect.any(Function));
    expect(serverEvents.listenerCount('error')).toBe(0);
  });

  it('rejects a synchronous listen failure and removes its temporary error listener', async () => {
    const serverEvents = new EventEmitter();
    const bindError = new Error('bind failed');
    const server = Object.assign(serverEvents, {
      listen: vi.fn(() => {
        throw bindError;
      }),
    });

    await expect(startApiServer(server, { host: '0.0.0.0', port: 10000 })).rejects.toBe(bindError);
    expect(serverEvents.listenerCount('error')).toBe(0);
  });

  it('rejects an error emitted before listening and removes its temporary listener', async () => {
    const serverEvents = new EventEmitter();
    const bindError = new Error('address unavailable');
    const server = Object.assign(serverEvents, {
      listen: vi.fn(() => queueMicrotask(() => serverEvents.emit('error', bindError))),
    });

    await expect(startApiServer(server, { host: '0.0.0.0', port: 10000 })).rejects.toBe(bindError);
    expect(serverEvents.listenerCount('error')).toBe(0);
  });

  it('wires SIGTERM to stop accepting requests and clean up once', async () => {
    const processEvents = new EventEmitter();
    const close = vi.fn((callback: (error?: Error) => void) => callback());
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();

    const remove = registerGracefulShutdown({
      processEvents,
      server: { close },
      cleanup,
      exit,
      timeoutMs: 100,
    });
    processEvents.emit('SIGTERM');
    processEvents.emit('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));

    expect(close).toHaveBeenCalledOnce();
    expect(cleanup).toHaveBeenCalledOnce();
    remove();
    expect(processEvents.listenerCount('SIGTERM')).toBe(0);
  });
});

describe('API Node transport', () => {
  it('returns the complete safe fallback with a generated request ID on conversion failure', async () => {
    const target = new FakeServerResponse();
    await handleNodeRequest(vi.fn(), incomingRequest('unsafe request id'), responseTarget(target), {
      requestIdFactory: () => 'generated-request-id',
      convertRequest: async () => {
        throw new Error('DATABASE_URL=must-not-leak');
      },
    });

    expect(target.statusCode).toBe(500);
    expect(target.headers.get('cache-control')).toBe('no-store');
    expect(target.headers.get('x-content-type-options')).toBe('nosniff');
    expect(target.headers.get('x-frame-options')).toBe('DENY');
    expect(target.headers.get('referrer-policy')).toBe('no-referrer');
    expect(target.headers.get('permissions-policy')).toBe(
      'camera=(), microphone=(), geolocation=()',
    );
    expect(target.headers.get('x-request-id')).toBe('generated-request-id');
    expect(target.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(JSON.parse(target.bodyText())).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' },
    });
    expect(target.bodyText()).not.toContain('DATABASE_URL');
    expect(target.bodyText()).not.toContain('unsafe request id');
  });

  it('preserves a validated incoming request ID in the safe handler-failure fallback', async () => {
    const target = new FakeServerResponse();
    await handleNodeRequest(
      async () => {
        throw new Error('handler secret');
      },
      incomingRequest('safe-request-123'),
      responseTarget(target),
      {
        requestIdFactory: () => 'generated-request-id',
        convertRequest: async () => new Request('http://specproof.internal/health/live'),
      },
    );

    expect(target.headers.get('x-request-id')).toBe('safe-request-123');
    expect(target.statusCode).toBe(500);
    expect(target.bodyText()).not.toContain('handler secret');
  });

  it('replaces an unsafe generated fallback request ID with a validated identifier', async () => {
    const target = new FakeServerResponse();
    await handleNodeRequest(vi.fn(), incomingRequest('unsafe request id'), responseTarget(target), {
      requestIdFactory: () => 'also unsafe generated id',
      convertRequest: async () => {
        throw new Error('conversion failed');
      },
    });

    expect(target.headers.get('x-request-id')).toMatch(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
    expect(target.headers.get('x-request-id')).not.toBe('also unsafe generated id');
  });

  it('streams an early chunk before the response stream completes', async () => {
    let finishStream: (() => void) | undefined;
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('event: first\n\n'));
          finishStream = () => {
            controller.enqueue(new TextEncoder().encode('event: second\n\n'));
            controller.close();
          };
        },
      }),
      { headers: { 'content-type': 'text/event-stream' } },
    );
    const target = new FakeServerResponse();
    const pending = writeResponse(response, responseTarget(target));

    await vi.waitFor(() => expect(target.bodyText()).toBe('event: first\n\n'));
    expect(target.writableEnded).toBe(false);
    finishStream?.();
    await pending;

    expect(target.bodyText()).toBe('event: first\n\nevent: second\n\n');
    expect(target.writableEnded).toBe(true);
  });

  it('honors ServerResponse backpressure before writing the next chunk', async () => {
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('first'));
          controller.enqueue(new TextEncoder().encode('second'));
          controller.close();
        },
      }),
    );
    const target = new FakeServerResponse();
    target.writeResult = false;
    const pending = writeResponse(response, responseTarget(target));

    await vi.waitFor(() => expect(target.bodyText()).toBe('first'));
    await Promise.resolve();
    expect(target.bodyText()).toBe('first');
    target.writeResult = true;
    target.emit('drain');
    await pending;

    expect(target.bodyText()).toBe('firstsecond');
  });

  it('cancels the response reader and does not end after a client disconnect', async () => {
    const cancel = vi.fn();
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('first'));
        },
        cancel,
      }),
    );
    const target = new FakeServerResponse();
    const pending = writeResponse(response, responseTarget(target));

    await vi.waitFor(() => expect(target.bodyText()).toBe('first'));
    target.emit('close');
    await pending;

    expect(cancel).toHaveBeenCalledOnce();
    expect(target.writableEnded).toBe(false);
    expect(target.listenerCount('close')).toBe(0);
  });

  it('finishes disconnect cleanup without waiting for a non-settling source cancel hook', async () => {
    const cancel = vi.fn(() => new Promise<void>(() => undefined));
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('first'));
        },
        cancel,
      }),
    );
    const target = new FakeServerResponse();
    const pending = writeResponse(response, responseTarget(target));

    await vi.waitFor(() => expect(target.bodyText()).toBe('first'));
    target.emit('close');
    const completion = await Promise.race([
      pending.then(() => 'completed'),
      new Promise((resolve) => setTimeout(() => resolve('timed-out'), 100)),
    ]);

    expect(completion).toBe('completed');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('cleans up listeners and returns only a generic error when a source stream fails', async () => {
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('first'));
          controller.error(new Error('stream secret'));
        },
      }),
    );
    const target = new FakeServerResponse();

    let failure: unknown;
    try {
      await writeResponse(response, responseTarget(target));
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe('Response streaming failed.');
    expect(String(failure)).not.toContain('stream secret');
    expect(target.listenerCount('close')).toBe(0);
    expect(target.listenerCount('error')).toBe(0);
    expect(target.listenerCount('drain')).toBe(0);
  });

  it('destroys a partially written transport instead of attempting a second response', async () => {
    const target = new FakeServerResponse();
    target.writeError = new Error('socket secret');
    await handleNodeRequest(
      async () => new Response('body'),
      incomingRequest('safe-request'),
      responseTarget(target),
      {
        requestIdFactory: () => 'generated-request-id',
        convertRequest: async () => new Request('http://specproof.internal/health/live'),
      },
    );

    expect(target.destroyed).toBe(true);
    expect(target.bodyText()).not.toContain('socket secret');
  });
});
