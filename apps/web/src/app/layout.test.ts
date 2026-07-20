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
    expect(metadata.alternates?.canonical?.toString()).toBe('https://demo.specproof.dev/');
    expect(metadata.openGraph).toMatchObject({
      title: expect.stringContaining('interactive verification prototype'),
      description: expect.stringContaining('interactive verification prototype'),
      siteName: 'SpecProof',
      url: new URL('https://demo.specproof.dev'),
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

  it.each([
    ['a non-HTTP protocol', 'ftp://demo.specproof.dev'],
    ['a username', 'https://operator@demo.specproof.dev'],
    ['a username and password', 'https://operator:secret@demo.specproof.dev'],
  ])('omits metadataBase for %s', async (_case, appUrl) => {
    vi.stubEnv('APP_URL', appUrl);
    vi.resetModules();

    const { metadata } = await import('./layout');

    expect(metadata.metadataBase).toBeUndefined();
  });

  it('validates the runtime configuration when the root server layout is evaluated', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', '');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', '');
    vi.resetModules();

    await expect(import('./layout')).rejects.toThrow(
      /SPECPROOF_RUNTIME_MODE.*SPECPROOF_ENVIRONMENT/,
    );
  });
});
