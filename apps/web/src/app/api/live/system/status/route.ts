import { WEB_RUNTIME_CONFIG } from '@/server/runtime-config.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NOT_FOUND_ENVELOPE = {
  error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
} as const;

function unavailableResponse(request: Request) {
  const candidate = request.headers.get('x-request-id');
  const requestId =
    candidate !== null && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(candidate)
      ? candidate
      : crypto.randomUUID();
  return Response.json(
    {
      error: {
        code: 'BACKEND_UNAVAILABLE',
        message: 'The live backend is temporarily unavailable.',
      },
    },
    {
      status: 503,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        'X-Request-ID': requestId,
      },
    },
  );
}

export async function GET(request: Request) {
  if (WEB_RUNTIME_CONFIG.runtimeMode === 'fixture') {
    return Response.json(NOT_FOUND_ENVELOPE, {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  try {
    const { proxyBackendSystemStatusFromServer } = await import('@/server/backend-client.server');
    return proxyBackendSystemStatusFromServer(request);
  } catch {
    return unavailableResponse(request);
  }
}
