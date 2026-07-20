import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('root metadata', () => {
  it('uses a valid absolute APP_URL as metadataBase and describes the prototype honestly', async () => {
    vi.stubEnv('APP_URL', 'https://demo.specproof.dev');
    vi.resetModules();

    const { metadata } = await import('./layout');

    expect(metadata.metadataBase?.toString()).toBe('https://demo.specproof.dev/');
    expect(metadata.openGraph).toMatchObject({
      title: expect.stringContaining('interactive verification prototype'),
      description: expect.stringContaining('interactive verification prototype'),
    });
    expect(metadata.twitter).toMatchObject({
      title: expect.stringContaining('interactive verification prototype'),
      description: expect.stringContaining('interactive verification prototype'),
    });
  });

  it('omits metadataBase when APP_URL is not a valid absolute URL', async () => {
    vi.stubEnv('APP_URL', '/relative-only');
    vi.resetModules();

    const { metadata } = await import('./layout');

    expect(metadata.metadataBase).toBeUndefined();
  });
});
