import {
  MutationRequestEnvelopeSchema,
  replayRunEvents,
  type MutationRequestEnvelope,
  type RunEvent,
} from '@specproof/contracts';

export class ApiValidationError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = 'INVALID_REQUEST', status = 400) {
    super(message);
    this.name = 'ApiValidationError';
    this.code = code;
    this.status = status;
  }
}

export const DEMO_RUN_ID = 'demo-password-reset';

export const DEMO_RUN_EVENTS: readonly RunEvent[] = [
  {
    id: 1,
    runId: DEMO_RUN_ID,
    phase: 'prepare_environment',
    status: 'running',
    safeMessage: 'Restoring the pinned offline dependency bundle.',
    timestamp: '2026-07-17T11:30:00.000Z',
  },
  {
    id: 2,
    runId: DEMO_RUN_ID,
    phase: 'prepare_environment',
    status: 'succeeded',
    safeMessage: 'The isolated execution workspace is ready.',
    timestamp: '2026-07-17T11:30:41.000Z',
  },
  {
    id: 3,
    runId: DEMO_RUN_ID,
    phase: 'baseline_tests',
    status: 'succeeded',
    safeMessage: 'All 14 existing checks passed.',
    timestamp: '2026-07-17T11:31:28.000Z',
  },
  {
    id: 4,
    runId: DEMO_RUN_ID,
    phase: 'generated_tests',
    status: 'running',
    safeMessage: 'Four requirement-tagged acceptance checks are ready.',
    timestamp: '2026-07-17T11:32:05.000Z',
  },
  {
    id: 5,
    runId: DEMO_RUN_ID,
    phase: 'requirement_evidence',
    status: 'running',
    requirementId: 'REQ-03',
    safeMessage: 'A repeat-use condition produced contradictory runtime evidence.',
    timestamp: '2026-07-17T11:32:18.000Z',
  },
  {
    id: 6,
    runId: DEMO_RUN_ID,
    phase: 'requirement_evidence',
    status: 'succeeded',
    safeMessage: 'Verification completed with two settled unmet conditions.',
    timestamp: '2026-07-17T11:32:31.000Z',
  },
] as const;

export function parseDemoMutationEnvelope(
  headers: Headers,
  trustedContext: { userId: string; projectId: string },
): MutationRequestEnvelope {
  const idempotencyKey = headers.get('idempotency-key');
  const expectedVersionHeader = headers.get('expected-version');

  if (!idempotencyKey) {
    throw new ApiValidationError('Idempotency-Key is required', 'IDEMPOTENCY_KEY_REQUIRED');
  }
  if (!expectedVersionHeader || !/^\d+$/.test(expectedVersionHeader)) {
    throw new ApiValidationError(
      'Expected-Version must be a non-negative integer',
      'EXPECTED_VERSION_REQUIRED',
    );
  }

  const parsed = MutationRequestEnvelopeSchema.safeParse({
    authorization: {
      ...trustedContext,
      permissions: ['read', 'write'],
    },
    idempotencyKey,
    expectedVersion: Number(expectedVersionHeader),
  });

  if (!parsed.success) {
    throw new ApiValidationError('Mutation envelope is invalid');
  }
  return parsed.data;
}

export function replayDemoEvents(lastEventIdHeader: string | null) {
  const value = lastEventIdHeader ?? '0';
  if (!/^\d+$/.test(value)) {
    throw new ApiValidationError('Last-Event-ID must be a non-negative integer');
  }

  const lastEventId = Number(value);
  if (!Number.isSafeInteger(lastEventId)) {
    throw new ApiValidationError('Last-Event-ID is outside the supported range');
  }

  return replayRunEvents(DEMO_RUN_EVENTS, lastEventId);
}

export function formatServerSentEvents(events: readonly RunEvent[]): string {
  return events
    .map((event) => `id: ${event.id}\nevent: run-event\ndata: ${JSON.stringify(event)}\n`)
    .join('\n');
}
