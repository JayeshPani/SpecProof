import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  ApiValidationError,
  DEMO_RUN_ID,
  formatServerSentEvents,
  parseDemoMutationEnvelope,
  replayDemoEvents,
} from './demo-control-plane';

const DemoVerificationBodySchema = z
  .object({
    sourceKind: z.enum(['github', 'zip', 'demo']).default('demo'),
  })
  .strict();

export async function createDemoVerificationFixture(request: Request) {
  try {
    const envelope = parseDemoMutationEnvelope(request.headers, {
      userId: 'user-demo',
      projectId: 'project-demo-password-reset',
    });
    const body = DemoVerificationBodySchema.parse(await request.json());

    return NextResponse.json(
      {
        data: {
          verificationId: 'verification-demo-password-reset',
          sourceKind: body.sourceKind,
          currentStage: 'project',
          version: envelope.expectedVersion + 1,
          next: '/demo/project-connect',
        },
        meta: { idempotencyKey: envelope.idempotencyKey, fixture: true },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof ApiValidationError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: { code: 'INVALID_BODY', message: 'The demo verification body is invalid.' } },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'A JSON request body is required.' } },
      { status: 400 },
    );
  }
}

export function getDemoRunFixture(runId: string) {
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

export function getDemoRunEventsFixture(request: Request, runId: string) {
  if (runId !== DEMO_RUN_ID) {
    return NextResponse.json(
      { error: { code: 'RUN_NOT_FOUND', message: 'The requested run does not exist.' } },
      { status: 404 },
    );
  }

  try {
    const replay = replayDemoEvents(request.headers.get('last-event-id'));
    return new Response(`retry: 5000\n\n${formatServerSentEvents(replay.events)}`, {
      headers: {
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Content-Type': 'text/event-stream; charset=utf-8',
        'X-Last-Event-ID': String(replay.nextLastEventId),
      },
    });
  } catch (error) {
    if (error instanceof ApiValidationError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    }
    throw error;
  }
}
