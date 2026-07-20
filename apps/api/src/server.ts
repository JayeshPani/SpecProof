import { randomUUID } from 'node:crypto';
import type { EventEmitter } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { Readable } from 'node:stream';

import { normalizeRequestId, safeResponseHeaders } from './security.js';

export type ApiFetchHandler = (request: Request) => Promise<Response>;

interface ListenServer extends Pick<EventEmitter, 'once' | 'off'> {
  listen(port: number, host: string, callback: () => void): unknown;
}

interface CloseServer {
  close(callback: (error?: Error) => void): unknown;
}

export interface NodeTransportOptions {
  requestIdFactory?: () => string;
  convertRequest?: (message: IncomingMessage) => Promise<Request>;
}

async function toRequest(message: IncomingMessage) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, item);
    } else if (value !== undefined) {
      headers.set(name, value);
    }
  }
  const method = message.method ?? 'GET';
  const init: RequestInit & { duplex?: 'half' } = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = Readable.toWeb(message) as ReadableStream<Uint8Array>;
    init.duplex = 'half';
  }
  return new Request(`http://specproof.internal${message.url ?? '/'}`, init);
}

function incomingRequestId(message: IncomingMessage) {
  const value = message.headers['x-request-id'];
  return Array.isArray(value) ? value[0] : value;
}

function transportRequestId(message: IncomingMessage, factory?: () => string) {
  try {
    return normalizeRequestId(incomingRequestId(message), factory ?? randomUUID);
  } catch {
    return normalizeRequestId(undefined, randomUUID);
  }
}

function destroyTransport(target: ServerResponse) {
  if (!target.destroyed) target.destroy();
}

function writeSafeTransportFailure(target: ServerResponse, requestId: string) {
  if (target.headersSent || target.writableEnded || target.destroyed) {
    destroyTransport(target);
    return;
  }
  try {
    target.statusCode = 500;
    for (const [name, value] of Object.entries({
      ...safeResponseHeaders(requestId),
      'content-type': 'application/json; charset=utf-8',
    })) {
      target.setHeader(name, value);
    }
    target.end(
      JSON.stringify({
        error: { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' },
      }),
    );
  } catch {
    destroyTransport(target);
  }
}

function waitForDrainOrDisconnect(target: ServerResponse) {
  if (target.destroyed) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const cleanup = () => {
      target.off('drain', onDrain);
      target.off('close', onClose);
      target.off('error', onError);
    };
    const onDrain = () => {
      cleanup();
      resolve(true);
    };
    const onClose = () => {
      cleanup();
      resolve(false);
    };
    const onError = () => {
      cleanup();
      resolve(false);
    };
    target.once('drain', onDrain);
    target.once('close', onClose);
    target.once('error', onError);
  });
}

export async function writeResponse(response: Response, target: ServerResponse) {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let disconnected = target.destroyed;
  let cancelPromise: Promise<void> | undefined;
  let resolveDisconnect: () => void = () => undefined;
  const disconnectSignal = new Promise<void>((resolve) => {
    resolveDisconnect = resolve;
  });

  const cancelReader = () => {
    if (reader === undefined) return Promise.resolve();
    cancelPromise ??= reader.cancel().catch(() => undefined);
    return cancelPromise;
  };
  const onDisconnect = () => {
    disconnected = true;
    resolveDisconnect();
    void cancelReader();
  };

  try {
    target.statusCode = response.status;
    response.headers.forEach((value, name) => target.setHeader(name, value));
    if (response.body === null) {
      target.end();
      return;
    }

    reader = response.body.getReader();
    target.once('close', onDisconnect);
    target.once('error', onDisconnect);

    while (!disconnected) {
      const next = await Promise.race([
        reader.read().then((result) => ({ kind: 'read' as const, result })),
        disconnectSignal.then(() => ({ kind: 'disconnect' as const })),
      ]);
      if (next.kind === 'disconnect') break;
      const { done, value } = next.result;
      if (done || disconnected) break;
      if (!target.write(Buffer.from(value))) {
        const writable = await waitForDrainOrDisconnect(target);
        if (!writable) disconnected = true;
      }
    }

    if (disconnected) {
      void cancelReader();
      return;
    }
    target.end();
  } catch {
    void cancelReader();
    throw new Error('Response streaming failed.');
  } finally {
    target.off('close', onDisconnect);
    target.off('error', onDisconnect);
  }
}

export async function handleNodeRequest(
  handler: ApiFetchHandler,
  request: IncomingMessage,
  response: ServerResponse,
  options: NodeTransportOptions = {},
) {
  const requestId = transportRequestId(request, options.requestIdFactory);
  let convertedRequest: Request;
  try {
    convertedRequest = await (options.convertRequest ?? toRequest)(request);
  } catch {
    writeSafeTransportFailure(response, requestId);
    return;
  }

  let fetchResponse: Response;
  try {
    fetchResponse = await handler(convertedRequest);
  } catch {
    writeSafeTransportFailure(response, requestId);
    return;
  }

  try {
    await writeResponse(fetchResponse, response);
  } catch {
    destroyTransport(response);
  }
}

export function createApiServer(handler: ApiFetchHandler, options: NodeTransportOptions = {}) {
  return createServer((request, response) => {
    void handleNodeRequest(handler, request, response, options);
  });
}

export function startApiServer(server: ListenServer, config: { host: '0.0.0.0'; port: number }) {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const cleanup = () => server.off('error', onError);
    const onError = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onListening = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    server.once('error', onError);
    try {
      server.listen(config.port, config.host, onListening);
    } catch (error) {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    }
  });
}

interface GracefulShutdownOptions {
  processEvents: Pick<EventEmitter, 'on' | 'off'>;
  server: CloseServer;
  cleanup: () => Promise<void>;
  exit: (code: number) => void;
  timeoutMs?: number;
}

export function registerGracefulShutdown(options: GracefulShutdownOptions) {
  let shuttingDown = false;
  const onSignal = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const timeout = setTimeout(() => options.exit(1), options.timeoutMs ?? 10_000);
    timeout.unref();
    options.server.close((error) => {
      void options
        .cleanup()
        .then(() => {
          clearTimeout(timeout);
          options.exit(error ? 1 : 0);
        })
        .catch(() => {
          clearTimeout(timeout);
          options.exit(1);
        });
    });
  };
  options.processEvents.on('SIGTERM', onSignal);
  return () => options.processEvents.off('SIGTERM', onSignal);
}
