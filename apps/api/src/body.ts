const DEFAULT_MAX_BYTES = 1024 * 1024;
const JSON_MEDIA_TYPE = /^application\/(?:json|[a-z0-9!#$&^_.+-]+\+json)(?:\s*;|$)/i;

export type BodyParseErrorCode = 'UNSUPPORTED_MEDIA_TYPE' | 'PAYLOAD_TOO_LARGE' | 'INVALID_JSON';

export class BodyParseError extends Error {
  constructor(
    readonly code: BodyParseErrorCode,
    readonly status: 400 | 413 | 415,
    message: string,
  ) {
    super(message);
    this.name = 'BodyParseError';
  }
}

export async function readJsonBody(request: Request, maxBytes = DEFAULT_MAX_BYTES) {
  const contentType = request.headers.get('content-type') ?? '';
  if (!JSON_MEDIA_TYPE.test(contentType)) {
    throw new BodyParseError('UNSUPPORTED_MEDIA_TYPE', 415, 'A JSON request body is required.');
  }
  if (request.body === null) {
    throw new BodyParseError('INVALID_JSON', 400, 'A valid JSON request body is required.');
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new BodyParseError('PAYLOAD_TOO_LARGE', 413, 'The JSON request body is too large.');
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return JSON.parse(text) as unknown;
  } catch {
    throw new BodyParseError('INVALID_JSON', 400, 'A valid JSON request body is required.');
  }
}
