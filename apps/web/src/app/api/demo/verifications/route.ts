import { NextResponse } from 'next/server';
import { z } from 'zod';

import { ApiValidationError, parseDemoMutationEnvelope } from '@/server/demo-control-plane';

export const runtime = 'nodejs';

const DemoVerificationBodySchema = z
  .object({
    sourceKind: z.enum(['github', 'zip', 'demo']).default('demo'),
  })
  .strict();

export async function POST(request: Request) {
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
