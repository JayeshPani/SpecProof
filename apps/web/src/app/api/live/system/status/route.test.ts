import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('@/server/backend-client.server');
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('GET /api/live/system/status', () => {
  it('returns the existing safe 404 in fixture mode without evaluating backend code', async () => {
    const backendFactory = vi.fn(() => {
      throw new Error('backend config must not be evaluated in fixture mode');
    });
    vi.doMock('@/server/backend-client.server', backendFactory);
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', 'fixture');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
    vi.stubEnv('SPECPROOF_BACKEND_URL', '');
    vi.stubEnv('SPECPROOF_BFF_SECRET', '');
    vi.resetModules();

    const { GET } = await import('./route');
    const response = await GET(new Request('https://specproof.example/api/live/system/status'));

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
    });
    expect(backendFactory).not.toHaveBeenCalled();
  });

  it('delegates to the server-only backend proxy in live mode', async () => {
    const proxyBackendSystemStatusFromServer = vi.fn(async () =>
      Response.json({ runtimeMode: 'live', readiness: 'ready' }),
    );
    vi.doMock('@/server/backend-client.server', () => ({ proxyBackendSystemStatusFromServer }));
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', 'live');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
    vi.resetModules();

    const request = new Request('https://specproof.example/api/live/system/status');
    const { GET } = await import('./route');
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(proxyBackendSystemStatusFromServer).toHaveBeenCalledWith(request);
  });

  it('returns the stable safe unavailable envelope when live backend configuration fails', async () => {
    vi.doMock('@/server/backend-client.server', () => {
      throw new Error('SPECPROOF_BFF_SECRET=must-not-leak');
    });
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', 'live');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
    vi.resetModules();

    const { GET } = await import('./route');
    const response = await GET(
      new Request('https://specproof.example/api/live/system/status', {
        headers: { 'x-request-id': 'request-123' },
      }),
    );

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('request-123');
    expect(await response.json()).toEqual({
      error: {
        code: 'BACKEND_UNAVAILABLE',
        message: 'The live backend is temporarily unavailable.',
      },
    });
  });
});
