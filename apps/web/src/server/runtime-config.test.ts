import { describe, expect, it } from 'vitest';

import { resolveWebRuntimeConfig } from './runtime-config';

const baseEnvironment = {
  NODE_ENV: 'production',
  SPECPROOF_RUNTIME_MODE: 'fixture',
  SPECPROOF_ENVIRONMENT: 'staging',
} as const;

const liveOnlySecrets = [
  'DATABASE_URL',
  'OPENAI_API_KEY',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_APP_ID',
  'GITHUB_APP_PRIVATE_KEY',
  'GITHUB_WEBHOOK_SECRET',
  'SPECPROOF_ARTIFACT_BUCKET',
  'SPECPROOF_STATE_MACHINE_ARN',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'SPECPROOF_BACKEND_URL',
  'SPECPROOF_BFF_SECRET',
  'SPECPROOF_WEB_ORIGIN',
] as const;

describe('web runtime configuration', () => {
  it('uses fixture and local defaults only in tests', () => {
    expect(resolveWebRuntimeConfig({ NODE_ENV: 'test' })).toEqual({
      runtimeMode: 'fixture',
      environment: 'local',
    });
  });

  it.each(['development', 'production'])('rejects missing variables in %s', (nodeEnvironment) => {
    expect(() => resolveWebRuntimeConfig({ NODE_ENV: nodeEnvironment })).toThrow(
      /SPECPROOF_RUNTIME_MODE.*SPECPROOF_ENVIRONMENT/,
    );
  });

  it.each([
    ['SPECPROOF_RUNTIME_MODE', 'preview'],
    ['SPECPROOF_ENVIRONMENT', 'preview'],
  ])('rejects an invalid %s value', (name, value) => {
    expect(() =>
      resolveWebRuntimeConfig({
        ...baseEnvironment,
        [name]: value,
      }),
    ).toThrow(name);
  });

  it('rejects fixture mode in production', () => {
    expect(() =>
      resolveWebRuntimeConfig({
        ...baseEnvironment,
        SPECPROOF_ENVIRONMENT: 'production',
      }),
    ).toThrow(/fixture.*production/i);
  });

  it.each(liveOnlySecrets)('rejects non-empty %s in a Vercel fixture deployment', (secret) => {
    expect(() =>
      resolveWebRuntimeConfig({
        ...baseEnvironment,
        VERCEL: '1',
        [secret]: 'must-not-be-present',
      }),
    ).toThrow(secret);
  });

  it('rejects a whitespace-only live secret in a Vercel fixture deployment', () => {
    expect(() =>
      resolveWebRuntimeConfig({
        ...baseEnvironment,
        VERCEL: '1',
        DATABASE_URL: '   ',
      }),
    ).toThrow('DATABASE_URL');
  });

  it('accepts a secret-free fixture staging deployment on Vercel', () => {
    expect(
      resolveWebRuntimeConfig({
        ...baseEnvironment,
        VERCEL: '1',
        DATABASE_URL: '',
        OPENAI_API_KEY: '',
      }),
    ).toEqual({ runtimeMode: 'fixture', environment: 'staging' });
  });
});
