import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

type ConstantTimeCompare = (left: Uint8Array, right: Uint8Array) => boolean;

const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function normalizeRequestId(
  candidate: string | null | undefined,
  factory: () => string = randomUUID,
) {
  if (candidate !== null && candidate !== undefined && REQUEST_ID_PATTERN.test(candidate)) {
    return candidate;
  }
  const generated = factory();
  return REQUEST_ID_PATTERN.test(generated) ? generated : randomUUID();
}

export function constantTimeTokenMatch(
  candidate: string,
  expected: string,
  compare: ConstantTimeCompare = timingSafeEqual,
) {
  const candidateDigest = createHash('sha256').update(candidate, 'utf8').digest();
  const expectedDigest = createHash('sha256').update(expected, 'utf8').digest();
  const digestMatches = compare(candidateDigest, expectedDigest);
  return (
    digestMatches && Buffer.byteLength(candidate, 'utf8') === Buffer.byteLength(expected, 'utf8')
  );
}

export function safeResponseHeaders(requestId: string): Record<string, string> {
  return {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'x-request-id': requestId,
  };
}
