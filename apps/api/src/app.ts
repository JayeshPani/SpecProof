import type { ApiRuntimeConfig } from './config.js';
import { constantTimeTokenMatch, normalizeRequestId, safeResponseHeaders } from './security.js';

export interface ApiHandlerDependencies {
  config: ApiRuntimeConfig;
  probeDatabase: () => Promise<void>;
  requestIdFactory?: () => string;
}

type ErrorCode =
  | 'CORS_FORBIDDEN'
  | 'INTERNAL_ERROR'
  | 'METHOD_NOT_ALLOWED'
  | 'NOT_FOUND'
  | 'NOT_READY'
  | 'UNAUTHORIZED';

const errorMessages: Record<ErrorCode, string> = {
  CORS_FORBIDDEN: 'The request origin is not allowed.',
  INTERNAL_ERROR: 'The request could not be completed.',
  METHOD_NOT_ALLOWED: 'The request method is not supported.',
  NOT_FOUND: 'The requested resource was not found.',
  NOT_READY: 'The service is not ready.',
  UNAUTHORIZED: 'Authentication is required.',
};

function jsonResponse(
  requestId: string,
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {},
) {
  return Response.json(body, {
    status,
    headers: { ...safeResponseHeaders(requestId), ...extraHeaders },
  });
}

function errorResponse(
  requestId: string,
  code: ErrorCode,
  status: number,
  extraHeaders: Record<string, string> = {},
) {
  return jsonResponse(
    requestId,
    { error: { code, message: errorMessages[code] } },
    status,
    extraHeaders,
  );
}

function corsHeaders(origin: string | null, allowedOrigin: string): Record<string, string> {
  return origin === allowedOrigin && allowedOrigin !== ''
    ? { 'access-control-allow-origin': allowedOrigin, vary: 'Origin' }
    : (Object.create(null) as Record<string, string>);
}

const knownPaths = new Set(['/health/live', '/health/ready', '/v1/system/status']);

export function createApiHandler(dependencies: ApiHandlerDependencies) {
  const { config, probeDatabase } = dependencies;
  const requestIdFactory = dependencies.requestIdFactory ?? (() => crypto.randomUUID());

  return async function handleApiRequest(request: Request): Promise<Response> {
    let requestId = 'unavailable';
    try {
      requestId = normalizeRequestId(request.headers.get('x-request-id'), requestIdFactory);
      const url = new URL(request.url);
      const origin = request.headers.get('origin');
      if (origin !== null && origin !== config.webOrigin) {
        return errorResponse(requestId, 'CORS_FORBIDDEN', 403);
      }
      const allowedCorsHeaders = corsHeaders(origin, config.webOrigin);

      if (!knownPaths.has(url.pathname)) {
        return errorResponse(requestId, 'NOT_FOUND', 404, allowedCorsHeaders);
      }

      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            ...safeResponseHeaders(requestId),
            ...allowedCorsHeaders,
            'access-control-allow-methods': 'GET, OPTIONS',
            'access-control-allow-headers': 'Content-Type, X-Request-ID',
          },
        });
      }
      if (request.method !== 'GET') {
        return errorResponse(requestId, 'METHOD_NOT_ALLOWED', 405, {
          ...allowedCorsHeaders,
          allow: 'GET, OPTIONS',
        });
      }

      if (url.pathname === '/health/live') {
        return jsonResponse(requestId, { status: 'ok' }, 200, allowedCorsHeaders);
      }

      if (url.pathname === '/v1/system/status') {
        const token = request.headers.get('x-specproof-bff-token') ?? '';
        if (config.bffSecret.length < 32 || !constantTimeTokenMatch(token, config.bffSecret)) {
          return errorResponse(requestId, 'UNAUTHORIZED', 401, allowedCorsHeaders);
        }
      }

      try {
        await probeDatabase();
      } catch {
        return errorResponse(requestId, 'NOT_READY', 503, allowedCorsHeaders);
      }

      if (url.pathname === '/health/ready') {
        return jsonResponse(requestId, { status: 'ready' }, 200, allowedCorsHeaders);
      }
      return jsonResponse(
        requestId,
        {
          runtimeMode: config.runtimeMode,
          environment: config.environment,
          release: config.release,
          readiness: 'ready',
        },
        200,
        allowedCorsHeaders,
      );
    } catch {
      return errorResponse(requestId, 'INTERNAL_ERROR', 500);
    }
  };
}
