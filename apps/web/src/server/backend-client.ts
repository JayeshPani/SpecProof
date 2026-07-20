import { randomUUID } from 'node:crypto';

import type { BackendConfig } from './backend-config';

export type BackendClientConfig = BackendConfig;

type FetchImplementation = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

interface BackendClientDependencies {
  config: BackendClientConfig;
  fetchImpl?: FetchImplementation;
  requestIdFactory?: () => string;
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const STATUS_FIELDS = ['environment', 'readiness', 'release', 'runtimeMode'] as const;

function safeRequestId(candidate: string | null, factory: () => string) {
  return candidate !== null && REQUEST_ID_PATTERN.test(candidate) ? candidate : factory();
}

function safeHeaders(requestId: string) {
  return {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'x-request-id': requestId,
  };
}

function unavailable(requestId: string) {
  return Response.json(
    {
      error: {
        code: 'BACKEND_UNAVAILABLE',
        message: 'The live backend is temporarily unavailable.',
      },
    },
    { status: 503, headers: safeHeaders(requestId) },
  );
}

async function readBoundedResponse(response: Response, maxBytes: number) {
  if (response.body === null) throw new Error('missing body');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('response too large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function parseStatus(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('schema');
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (
    keys.length !== STATUS_FIELDS.length ||
    !keys.every((key, index) => key === STATUS_FIELDS[index]) ||
    record.runtimeMode !== 'live' ||
    !['local', 'staging', 'production'].includes(String(record.environment)) ||
    record.readiness !== 'ready' ||
    typeof record.release !== 'string' ||
    !/^(?:[0-9a-f]{7,64}|local|test)$/i.test(record.release)
  ) {
    throw new Error('schema');
  }
  return {
    runtimeMode: 'live' as const,
    environment: record.environment as 'local' | 'staging' | 'production',
    release: record.release,
    readiness: 'ready' as const,
  };
}

export async function proxyBackendSystemStatus(
  request: Request,
  dependencies: BackendClientDependencies,
) {
  const requestId = safeRequestId(
    request.headers.get('x-request-id'),
    dependencies.requestIdFactory ?? randomUUID,
  );
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), dependencies.config.timeoutMs);
  try {
    const response = await (dependencies.fetchImpl ?? fetch)(
      `${dependencies.config.baseUrl}/v1/system/status`,
      {
        method: 'GET',
        headers: {
          'x-specproof-bff-token': dependencies.config.bffSecret,
          'x-request-id': requestId,
          accept: 'application/json',
        },
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      },
    );
    if (response.status !== 200) throw new Error('upstream status');
    const contentType = response.headers.get('content-type') ?? '';
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) throw new Error('content type');
    const parsed = parseStatus(
      JSON.parse(
        await readBoundedResponse(response, dependencies.config.maxResponseBytes),
      ) as unknown,
    );
    return Response.json(parsed, { status: 200, headers: safeHeaders(requestId) });
  } catch {
    return unavailable(requestId);
  } finally {
    clearTimeout(timeout);
  }
}
