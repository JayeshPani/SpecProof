import { describe, expect, it } from 'vitest';

import { resolveBackendConfig } from './backend-config';

const stagingEnvironment = {
  NODE_ENV: 'production',
  SPECPROOF_ENVIRONMENT: 'staging',
  SPECPROOF_BACKEND_URL: 'https://specproof-api.onrender.com',
  SPECPROOF_BFF_SECRET: 's'.repeat(32),
} as const;

describe('server-only backend configuration', () => {
  it('resolves an HTTPS backend with a short bounded timeout', () => {
    expect(resolveBackendConfig(stagingEnvironment)).toEqual({
      baseUrl: 'https://specproof-api.onrender.com',
      bffSecret: stagingEnvironment.SPECPROOF_BFF_SECRET,
      timeoutMs: 3000,
      maxResponseBytes: 65_536,
    });
  });

  it.each(['http://api.example', '/relative', 'not-a-url', 'https://api.example/path'])(
    'rejects unsafe deployed backend URLs without exposing them: %j',
    (backendUrl) => {
      try {
        resolveBackendConfig({ ...stagingEnvironment, SPECPROOF_BACKEND_URL: backendUrl });
        throw new Error('expected configuration to fail');
      } catch (error) {
        expect(String(error)).toContain('SPECPROOF_BACKEND_URL');
        expect(String(error)).not.toContain(backendUrl);
      }
    },
  );

  it('allows HTTP only for a local loopback backend', () => {
    expect(
      resolveBackendConfig({
        ...stagingEnvironment,
        SPECPROOF_ENVIRONMENT: 'local',
        SPECPROOF_BACKEND_URL: 'http://127.0.0.1:10000',
      }).baseUrl,
    ).toBe('http://127.0.0.1:10000');
  });

  it('requires a minimum 32-character secret without exposing it', () => {
    const secret = 'short-secret';
    try {
      resolveBackendConfig({ ...stagingEnvironment, SPECPROOF_BFF_SECRET: secret });
      throw new Error('expected configuration to fail');
    } catch (error) {
      expect(String(error)).toContain('SPECPROOF_BFF_SECRET');
      expect(String(error)).not.toContain(secret);
    }
  });

  it.each(['0', '99', '5001', '1.5', 'slow'])('rejects unsafe timeout values: %j', (timeout) => {
    expect(() =>
      resolveBackendConfig({
        ...stagingEnvironment,
        SPECPROOF_BACKEND_TIMEOUT_MS: timeout,
      }),
    ).toThrow('SPECPROOF_BACKEND_TIMEOUT_MS');
  });
});
