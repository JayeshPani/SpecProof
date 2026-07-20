import { describe, expect, it, vi } from 'vitest';

import { BodyParseError, readJsonBody } from '../src/body.js';
import {
  constantTimeTokenMatch,
  normalizeRequestId,
  safeResponseHeaders,
} from '../src/security.js';

describe('API security primitives', () => {
  it.each([
    ['request-123', 'request-123'],
    [' bad request id ', 'generated-id'],
    ['', 'generated-id'],
    ['a'.repeat(129), 'generated-id'],
  ])('validates or generates request IDs', (candidate, expected) => {
    expect(normalizeRequestId(candidate, () => 'generated-id')).toBe(expected);
  });

  it('uses an equal-length constant-time comparison path for matching and different-length tokens', () => {
    const compare = vi.fn((left: Uint8Array, right: Uint8Array) => {
      expect(left.byteLength).toBe(right.byteLength);
      return Buffer.from(left).equals(Buffer.from(right));
    });

    expect(constantTimeTokenMatch('a'.repeat(32), 'a'.repeat(32), compare)).toBe(true);
    expect(constantTimeTokenMatch('short', 'a'.repeat(32), compare)).toBe(false);
    expect(compare).toHaveBeenCalledTimes(2);
  });

  it('provides the complete safe non-cacheable header set', () => {
    const headers = safeResponseHeaders('request-123');
    expect(headers).toMatchObject({
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      'x-request-id': 'request-123',
    });
  });
});

describe('bounded JSON request parsing', () => {
  it('parses JSON media types within the one MiB bound', async () => {
    const request = new Request('https://api.example/v1/resource', {
      method: 'POST',
      headers: { 'content-type': 'application/merge-patch+json; charset=utf-8' },
      body: JSON.stringify({ value: 42 }),
    });

    await expect(readJsonBody(request)).resolves.toEqual({ value: 42 });
  });

  it.each(['text/plain', 'application/x-www-form-urlencoded', ''])(
    'rejects a non-JSON media type: %j',
    async (contentType) => {
      const request = new Request('https://api.example/v1/resource', {
        method: 'POST',
        headers: contentType ? { 'content-type': contentType } : undefined,
        body: '{}',
      });
      await expect(readJsonBody(request)).rejects.toMatchObject<BodyParseError>({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        status: 415,
      });
    },
  );

  it('rejects malformed or invalid UTF-8 JSON safely', async () => {
    const invalidUtf8 = new Uint8Array([0xc3, 0x28]);
    const request = new Request('https://api.example/v1/resource', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: invalidUtf8,
    });
    await expect(readJsonBody(request)).rejects.toMatchObject({
      code: 'INVALID_JSON',
      status: 400,
    });
  });

  it('aborts the stream as soon as the bound is exceeded', async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(9));
      },
      cancel,
    });
    const request = new Request('https://api.example/v1/resource', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      duplex: 'half',
    } as RequestInit & { duplex: 'half' });

    await expect(readJsonBody(request, 8)).rejects.toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      status: 413,
    });
    expect(cancel).toHaveBeenCalledOnce();
  });
});
