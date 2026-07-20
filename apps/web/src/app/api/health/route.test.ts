import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('GET /api/health', () => {
  it('returns the strict fixture staging health contract without caching', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', 'fixture');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abc123def456');
    vi.stubEnv('OPENAI_API_KEY', '');
    vi.resetModules();

    const { GET } = await import('./route');
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      runtimeMode: 'fixture',
      environment: 'staging',
      release: 'abc123def456',
    });
  });

  it('uses local when a release identifier is unavailable', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', 'fixture');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    vi.resetModules();

    const { GET } = await import('./route');
    const response = await GET();

    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      runtimeMode: 'fixture',
      environment: 'staging',
      release: 'local',
    });
  });
});
