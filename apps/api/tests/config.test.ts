import { describe, expect, it } from 'vitest';

import { resolveApiRuntimeConfig } from '../src/config.js';

const stagingEnvironment = {
  NODE_ENV: 'production',
  SPECPROOF_RUNTIME_MODE: 'live',
  SPECPROOF_ENVIRONMENT: 'staging',
  DATABASE_URL: 'postgresql://user:password@private.example/specproof',
  SPECPROOF_BFF_SECRET: 'b'.repeat(32),
  SPECPROOF_WEB_ORIGIN: 'https://specproof.example',
  RENDER_GIT_COMMIT: 'a'.repeat(40),
  PORT: '10000',
} as const;

describe('API runtime configuration', () => {
  it('resolves a live Render-compatible configuration and fixes the host', () => {
    expect(resolveApiRuntimeConfig(stagingEnvironment)).toEqual({
      runtimeMode: 'live',
      environment: 'staging',
      databaseUrl: stagingEnvironment.DATABASE_URL,
      bffSecret: stagingEnvironment.SPECPROOF_BFF_SECRET,
      webOrigin: stagingEnvironment.SPECPROOF_WEB_ORIGIN,
      release: 'a'.repeat(40),
      host: '0.0.0.0',
      port: 10000,
    });
  });

  it('permits fixture mode only in tests', () => {
    expect(
      resolveApiRuntimeConfig({
        ...stagingEnvironment,
        NODE_ENV: 'test',
        SPECPROOF_RUNTIME_MODE: 'fixture',
      }).runtimeMode,
    ).toBe('fixture');

    expect(() =>
      resolveApiRuntimeConfig({
        ...stagingEnvironment,
        SPECPROOF_RUNTIME_MODE: 'fixture',
      }),
    ).toThrow(/fixture.*tests/i);
  });

  it('uses explicit non-deployment release fallbacks only in local and test environments', () => {
    expect(
      resolveApiRuntimeConfig({
        NODE_ENV: 'development',
        SPECPROOF_RUNTIME_MODE: 'live',
        SPECPROOF_ENVIRONMENT: 'local',
        PORT: '10000',
      }).release,
    ).toBe('local');
    expect(
      resolveApiRuntimeConfig({
        NODE_ENV: 'test',
        SPECPROOF_RUNTIME_MODE: 'fixture',
        SPECPROOF_ENVIRONMENT: 'local',
        PORT: '10000',
      }).release,
    ).toBe('test');
  });

  it('requires a safe Render commit as the deployed release identifier', () => {
    expect(() => resolveApiRuntimeConfig({ ...stagingEnvironment, RENDER_GIT_COMMIT: '' })).toThrow(
      'RENDER_GIT_COMMIT',
    );
    expect(() =>
      resolveApiRuntimeConfig({ ...stagingEnvironment, RENDER_GIT_COMMIT: 'not-a-commit' }),
    ).toThrow('RENDER_GIT_COMMIT');
  });

  it.each(['preview', '', 'production-preview'])('rejects invalid environments: %j', (value) => {
    expect(() =>
      resolveApiRuntimeConfig({
        ...stagingEnvironment,
        SPECPROOF_ENVIRONMENT: value,
      }),
    ).toThrow('SPECPROOF_ENVIRONMENT');
  });

  it.each(['staging', 'production'])('requires live credentials in %s', (environment) => {
    for (const name of ['DATABASE_URL', 'SPECPROOF_BFF_SECRET', 'SPECPROOF_WEB_ORIGIN']) {
      expect(() =>
        resolveApiRuntimeConfig({
          ...stagingEnvironment,
          SPECPROOF_ENVIRONMENT: environment,
          [name]: '',
        }),
      ).toThrow(name);
    }
  });

  it('rejects a short BFF secret without exposing its value', () => {
    const secret = 'too-short-secret';
    expect(() =>
      resolveApiRuntimeConfig({
        ...stagingEnvironment,
        SPECPROOF_BFF_SECRET: secret,
      }),
    ).toThrowError(expect.not.stringContaining(secret));
  });

  it.each([
    'http://specproof.example',
    '/relative',
    'not-a-url',
    'https://specproof.example/path',
    'https://user:password@specproof.example',
  ])('rejects an unsafe deployed web origin without echoing it: %j', (origin) => {
    try {
      resolveApiRuntimeConfig({ ...stagingEnvironment, SPECPROOF_WEB_ORIGIN: origin });
      throw new Error('expected configuration to fail');
    } catch (error) {
      expect(String(error)).toContain('SPECPROOF_WEB_ORIGIN');
      expect(String(error)).not.toContain(origin);
    }
  });

  it.each(['0', '1', '80', '1023', '65536', '1.5', 'abc', ' 10000'])(
    'rejects reserved or invalid ports: %j',
    (port) => {
      expect(() => resolveApiRuntimeConfig({ ...stagingEnvironment, PORT: port })).toThrow('PORT');
    },
  );

  it('does not expose configured values in an aggregate missing-variable error', () => {
    const databaseUrl = stagingEnvironment.DATABASE_URL;
    try {
      resolveApiRuntimeConfig({
        ...stagingEnvironment,
        DATABASE_URL: '',
        SPECPROOF_BFF_SECRET: '',
      });
      throw new Error('expected configuration to fail');
    } catch (error) {
      expect(String(error)).toContain('DATABASE_URL');
      expect(String(error)).toContain('SPECPROOF_BFF_SECRET');
      expect(String(error)).not.toContain(databaseUrl);
    }
  });
});
