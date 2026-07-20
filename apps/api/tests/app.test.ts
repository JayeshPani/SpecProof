import { describe, expect, it, vi } from 'vitest';

import { createApiHandler, type ApiHandlerDependencies } from '../src/app.js';

const config = {
  runtimeMode: 'live',
  environment: 'staging',
  databaseUrl: 'postgresql://private',
  bffSecret: 's'.repeat(32),
  webOrigin: 'https://specproof.example',
  release: 'release-123',
  host: '0.0.0.0',
  port: 10000,
} as const;

function makeHandler(overrides: Partial<ApiHandlerDependencies> = {}) {
  return createApiHandler({
    config,
    probeDatabase: vi.fn().mockResolvedValue(undefined),
    requestIdFactory: () => 'generated-request-id',
    ...overrides,
  });
}

async function body(response: Response) {
  return response.json() as Promise<unknown>;
}

describe('SpecProof Render API', () => {
  it('serves public liveness without running the database probe', async () => {
    const probeDatabase = vi.fn();
    const response = await makeHandler({ probeDatabase })(
      new Request('https://api.example/health/live'),
    );

    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ status: 'ok' });
    expect(probeDatabase).not.toHaveBeenCalled();
  });

  it('serves readiness only when the database probe succeeds', async () => {
    const response = await makeHandler()(new Request('https://api.example/health/ready'));
    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({ status: 'ready' });
  });

  it('returns a safe 503 when readiness fails', async () => {
    const probeDatabase = vi.fn().mockRejectedValue(new Error('postgresql://secret@host'));
    const response = await makeHandler({ probeDatabase })(
      new Request('https://api.example/health/ready'),
    );

    expect(response.status).toBe(503);
    expect(JSON.stringify(await body(response))).toBe(
      JSON.stringify({ error: { code: 'NOT_READY', message: 'The service is not ready.' } }),
    );
  });

  it('protects system status and returns only the release-safe contract', async () => {
    const response = await makeHandler()(
      new Request('https://api.example/v1/system/status', {
        headers: { 'x-specproof-bff-token': config.bffSecret },
      }),
    );

    expect(response.status).toBe(200);
    expect(await body(response)).toEqual({
      runtimeMode: 'live',
      environment: 'staging',
      release: 'release-123',
      readiness: 'ready',
    });
  });

  it.each([undefined, '', 'wrong-token', 'Bearer wrong-token'])(
    'uses the same safe 401 for every protected failure: %j',
    async (token) => {
      const headers = token === undefined ? undefined : { 'x-specproof-bff-token': token };
      const response = await makeHandler()(
        new Request('https://api.example/v1/system/status', { headers }),
      );
      expect(response.status).toBe(401);
      expect(await body(response)).toEqual({
        error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
      });
    },
  );

  it('never authorizes a protected route when the configured local secret is absent', async () => {
    const response = await createApiHandler({
      config: { ...config, environment: 'local', bffSecret: '' },
      probeDatabase: vi.fn().mockResolvedValue(undefined),
      requestIdFactory: () => 'request-id',
    })(new Request('https://api.example/v1/system/status'));

    expect(response.status).toBe(401);
    expect(await body(response)).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
    });
  });

  it('maps protected readiness failure to a safe 503 after authorization', async () => {
    const response = await makeHandler({
      probeDatabase: vi.fn().mockRejectedValue(new Error('database secret')),
    })(
      new Request('https://api.example/v1/system/status', {
        headers: { 'x-specproof-bff-token': config.bffSecret },
      }),
    );
    expect(response.status).toBe(503);
    expect(await body(response)).toEqual({
      error: { code: 'NOT_READY', message: 'The service is not ready.' },
    });
  });

  it('allows only the configured browser origin without credentials', async () => {
    const response = await makeHandler()(
      new Request('https://api.example/health/live', {
        headers: { origin: config.webOrigin },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe(config.webOrigin);
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
    expect(response.headers.get('vary')).toContain('Origin');
  });

  it('rejects another browser origin without reflecting it', async () => {
    const hostileOrigin = 'https://hostile.example';
    const response = await makeHandler()(
      new Request('https://api.example/health/live', { headers: { origin: hostileOrigin } }),
    );
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(JSON.stringify(await body(response))).not.toContain(hostileOrigin);
  });

  it('permits server-to-server requests without Origin', async () => {
    const response = await makeHandler()(
      new Request('https://api.example/v1/system/status', {
        headers: { 'x-specproof-bff-token': config.bffSecret },
      }),
    );
    expect(response.status).toBe(200);
  });

  it('answers an allowed preflight without a wildcard or credentials', async () => {
    const response = await makeHandler()(
      new Request('https://api.example/v1/system/status', {
        method: 'OPTIONS',
        headers: {
          origin: config.webOrigin,
          'access-control-request-method': 'GET',
        },
      }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(config.webOrigin);
    expect(response.headers.get('access-control-allow-methods')).toBe('GET, OPTIONS');
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('applies security headers and forwards only a valid request ID', async () => {
    const response = await makeHandler()(
      new Request('https://api.example/health/live', {
        headers: { 'x-request-id': 'upstream-request-123' },
      }),
    );
    expect(response.headers.get('x-request-id')).toBe('upstream-request-123');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('permissions-policy')).toContain('camera=()');

    const generated = await makeHandler()(
      new Request('https://api.example/health/live', { headers: { 'x-request-id': 'bad id' } }),
    );
    expect(generated.headers.get('x-request-id')).toBe('generated-request-id');
  });

  it('returns safe JSON 404 without exposing demo routes', async () => {
    for (const path of ['/not-found', '/api/demo/runs/demo-password-reset']) {
      const response = await makeHandler()(new Request(`https://api.example${path}`));
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(await body(response)).toEqual({
        error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
      });
    }
  });

  it('returns 405 and Allow for unsupported methods on known paths', async () => {
    const response = await makeHandler()(
      new Request('https://api.example/health/live', { method: 'POST' }),
    );
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET, OPTIONS');
    expect(await body(response)).toEqual({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'The request method is not supported.' },
    });
  });

  it('maps unexpected failures to a safe response without secret detail', async () => {
    const response = await makeHandler({
      requestIdFactory: () => {
        throw new Error('SPECPROOF_BFF_SECRET=super-secret');
      },
    })(new Request('https://api.example/health/live'));
    expect(response.status).toBe(500);
    expect(JSON.stringify(await body(response))).toBe(
      JSON.stringify({
        error: { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' },
      }),
    );
  });
});
