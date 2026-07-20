import { guardDemoFixtureRoute } from '@/server/demo-fixture-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ runId: string }> }) {
  const unavailable = guardDemoFixtureRoute();
  if (unavailable) return unavailable;

  const [{ runId }, { getDemoRunEventsFixture }] = await Promise.all([
    context.params,
    import('@/server/demo-fixtures'),
  ]);
  return getDemoRunEventsFixture(request, runId);
}
