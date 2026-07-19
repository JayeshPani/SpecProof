import { NextResponse } from 'next/server';

import { DEMO_RUN_ID } from '@/server/demo-control-plane';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  if (runId !== DEMO_RUN_ID) {
    return NextResponse.json(
      { error: { code: 'RUN_NOT_FOUND', message: 'The requested run does not exist.' } },
      { status: 404 },
    );
  }

  return NextResponse.json(
    {
      data: {
        id: DEMO_RUN_ID,
        stage: 'verify',
        status: 'succeeded',
        pinnedCommit: 'c19e5b2',
        runVersion: 2,
        contractVersion: 1,
        eventCursor: 6,
        existingTests: { passed: 14, total: 14 },
        generatedTests: { passed: 2, total: 4 },
        coverage: { verified: 2, totalInScope: 4, percentage: 50 },
        requirementOutcome: { verified: 2, unmet: 2, inconclusive: 0, notRun: 0 },
        next: '/demo/results',
      },
      meta: { fixture: true, authoritativeAt: '2026-07-17T11:32:31.000Z' },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
