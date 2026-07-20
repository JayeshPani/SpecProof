import { describe, expect, it } from 'vitest';

import nextConfig from './next.config';

describe('Next.js response headers', () => {
  it('applies the complete security policy to every route', async () => {
    expect(nextConfig.headers).toBeTypeOf('function');
    const rules = await nextConfig.headers!();

    expect(rules).toEqual([
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "frame-src 'none'",
              "object-src 'none'",
              "script-src 'self' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              "connect-src 'self'",
              "worker-src 'self' blob:",
              "manifest-src 'self'",
              'upgrade-insecure-requests',
            ].join('; '),
          },
        ],
      },
    ]);
  });

  it('never enables unsafe-eval in the production policy', async () => {
    const rules = await nextConfig.headers!();
    const policy = rules[0]?.headers.find(
      (header) => header.key === 'Content-Security-Policy',
    )?.value;

    expect(policy).not.toContain("'unsafe-eval'");
  });
});
