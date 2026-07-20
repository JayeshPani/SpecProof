import { afterEach, describe, expect, it, vi } from 'vitest';

import { proxyBackendSystemStatus, type BackendClientConfig } from './backend-client';

const config: BackendClientConfig = {
  baseUrl: 'https://specproof-api.onrender.com',
  bffSecret: 's'.repeat(32),
  timeoutMs: 3000,
  maxResponseBytes: 65_536,
};

const validStatus = {
  runtimeMode: 'live',
  environment: 'staging',
  release: 'a'.repeat(40),
  readiness: 'ready',
} as const;

afterEach(() => {
  vi.useRealTimers();
});

async function responseBody(response: Response) {
  return response.json() as Promise<unknown>;
}

describe('Vercel to Render system status proxy', () => {
  it('adds the BFF secret only upstream and returns a stripped safe response', async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      expect(String(input)).toBe('https://specproof-api.onrender.com/v1/system/status');
      const headers = new Headers(init?.headers);
      expect(headers.get('x-specproof-bff-token')).toBe(config.bffSecret);
      expect(headers.get('x-request-id')).toBe('browser-request-123');
      expect(init?.cache).toBe('no-store');
      expect(init?.redirect).toBe('error');
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return Response.json(validStatus, {
        headers: {
          'x-upstream-secret': config.bffSecret,
          'set-cookie': 'must-not-pass=1',
        },
      });
    });

    const response = await proxyBackendSystemStatus(
      new Request('https://specproof.example/api/live/system/status', {
        headers: { 'x-request-id': 'browser-request-123' },
      }),
      { config, fetchImpl, requestIdFactory: () => 'generated-id' },
    );

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('browser-request-123');
    expect(response.headers.get('x-upstream-secret')).toBeNull();
    expect(response.headers.get('set-cookie')).toBeNull();
    const proxiedBody = await responseBody(response);
    expect(JSON.stringify(proxiedBody)).not.toContain(config.bffSecret);
    expect(proxiedBody).toEqual(validStatus);
  });

  it('generates a request ID when the incoming value is unsafe', async () => {
    const fetchImpl = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      expect(new Headers(init?.headers).get('x-request-id')).toBe('generated-id');
      return Response.json(validStatus);
    });
    const response = await proxyBackendSystemStatus(
      new Request('https://specproof.example/api/live/system/status', {
        headers: { 'x-request-id': 'bad request id' },
      }),
      { config, fetchImpl, requestIdFactory: () => 'generated-id' },
    );
    expect(response.headers.get('x-request-id')).toBe('generated-id');
  });

  it('enforces the backend timeout', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(
      async (_input: string | URL | Request, init?: RequestInit): Promise<Response> =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const pending = proxyBackendSystemStatus(
      new Request('https://specproof.example/api/live/system/status'),
      { config: { ...config, timeoutMs: 100 }, fetchImpl, requestIdFactory: () => 'request-id' },
    );
    await vi.advanceTimersByTimeAsync(100);
    const response = await pending;
    expect(response.status).toBe(503);
    expect(await responseBody(response)).toEqual({
      error: {
        code: 'BACKEND_UNAVAILABLE',
        message: 'The live backend is temporarily unavailable.',
      },
    });
  });

  it.each([
    {
      name: 'network error',
      fetchImpl: async () => {
        throw new Error('getaddrinfo ENOTFOUND secret.internal');
      },
    },
    {
      name: 'upstream failure',
      fetchImpl: async () => Response.json({ secret: 'upstream' }, { status: 500 }),
    },
    {
      name: 'wrong content type',
      fetchImpl: async () => new Response(JSON.stringify(validStatus), { status: 200 }),
    },
    {
      name: 'malformed JSON',
      fetchImpl: async () =>
        new Response('{', { status: 200, headers: { 'content-type': 'application/json' } }),
    },
    {
      name: 'invalid status schema',
      fetchImpl: async () => Response.json({ ...validStatus, runtimeMode: 'fixture' }),
    },
    {
      name: 'unexpected status fields',
      fetchImpl: async () => Response.json({ ...validStatus, databaseUrl: 'postgresql://secret' }),
    },
    {
      name: 'unsafe release identifier',
      fetchImpl: async () => Response.json({ ...validStatus, release: 'postgresql://secret' }),
    },
    {
      name: 'oversized response',
      fetchImpl: async () =>
        Response.json({ ...validStatus, padding: 'x'.repeat(config.maxResponseBytes) }),
    },
  ])('returns one stable unavailable envelope for $name', async ({ fetchImpl }) => {
    const response = await proxyBackendSystemStatus(
      new Request('https://specproof.example/api/live/system/status'),
      { config, fetchImpl, requestIdFactory: () => 'request-id' },
    );
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('request-id');
    expect(await responseBody(response)).toEqual({
      error: {
        code: 'BACKEND_UNAVAILABLE',
        message: 'The live backend is temporarily unavailable.',
      },
    });
  });
});
