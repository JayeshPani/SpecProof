import { WEB_RUNTIME_CONFIG } from '@/server/runtime-config.server';

export const dynamic = 'force-dynamic';

export function GET() {
  const release = process.env.VERCEL_GIT_COMMIT_SHA?.trim() || 'local';

  return Response.json(
    {
      status: 'ok',
      runtimeMode: WEB_RUNTIME_CONFIG.runtimeMode,
      environment: WEB_RUNTIME_CONFIG.environment,
      release,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
