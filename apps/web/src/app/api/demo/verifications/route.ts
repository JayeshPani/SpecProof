import { guardDemoFixtureRoute } from '@/server/demo-fixture-guard';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const unavailable = guardDemoFixtureRoute();
  if (unavailable) return unavailable;

  const { createDemoVerificationFixture } = await import('@/server/demo-fixtures');
  return createDemoVerificationFixture(request);
}
