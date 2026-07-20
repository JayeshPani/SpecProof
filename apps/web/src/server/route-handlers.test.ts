import { afterEach, describe, expect, it, vi } from 'vitest';

const params = (runId: string) => ({ params: Promise.resolve({ runId }) });

const expectedFixtureRun = {
  data: {
    id: 'demo-password-reset',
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
} as const;

const expectedSseReplay = [
  'retry: 5000',
  '',
  'id: 4',
  'event: run-event',
  'data: {"id":4,"runId":"demo-password-reset","phase":"generated_tests","status":"running","safeMessage":"Four requirement-tagged acceptance checks are ready.","timestamp":"2026-07-17T11:32:05.000Z"}',
  '',
  'id: 5',
  'event: run-event',
  'data: {"id":5,"runId":"demo-password-reset","phase":"requirement_evidence","status":"running","requirementId":"REQ-03","safeMessage":"A repeat-use condition produced contradictory runtime evidence.","timestamp":"2026-07-17T11:32:18.000Z"}',
  '',
  'id: 6',
  'event: run-event',
  'data: {"id":6,"runId":"demo-password-reset","phase":"requirement_evidence","status":"succeeded","safeMessage":"Verification completed with two settled unmet conditions.","timestamp":"2026-07-17T11:32:31.000Z"}',
  '',
].join('\n');

async function loadRouteHandlers(runtimeMode: 'fixture' | 'live' = 'fixture') {
  vi.stubEnv('SPECPROOF_RUNTIME_MODE', runtimeMode);
  vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
  vi.resetModules();
  const [verifications, runs, events] = await Promise.all([
    import('@/app/api/demo/verifications/route'),
    import('@/app/api/demo/runs/[runId]/route'),
    import('@/app/api/demo/runs/[runId]/events/route'),
  ]);

  return {
    createVerification: verifications.POST,
    getRun: runs.GET,
    getRunEvents: events.GET,
  };
}

afterEach(() => {
  vi.doUnmock('@/server/demo-fixtures');
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('demo route handlers', () => {
  it('creates an idempotent versioned fixture draft', async () => {
    const { createVerification } = await loadRouteHandlers();
    const response = await createVerification(
      new Request('http://specproof.test/api/demo/verifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'demo-create-001',
          'Expected-Version': '0',
        },
        body: JSON.stringify({ sourceKind: 'demo' }),
      }),
    );

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      data: {
        verificationId: 'verification-demo-password-reset',
        sourceKind: 'demo',
        currentStage: 'project',
        version: 1,
        next: '/demo/project-connect',
      },
      meta: { idempotencyKey: 'demo-create-001', fixture: true },
    });
  });

  it('returns the authoritative partial-result fixture', async () => {
    const { getRun } = await loadRouteHandlers();
    const response = await getRun(
      new Request('http://specproof.test/api/demo/runs/demo-password-reset'),
      params('demo-password-reset'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual(expectedFixtureRun);
  });

  it('resumes SSE strictly after Last-Event-ID', async () => {
    const { getRunEvents } = await loadRouteHandlers();
    const response = await getRunEvents(
      new Request('http://specproof.test/api/demo/runs/demo-password-reset/events', {
        headers: { 'Last-Event-ID': '3' },
      }),
      params('demo-password-reset'),
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(response.headers.get('connection')).toBe('keep-alive');
    expect(response.headers.get('x-last-event-id')).toBe('6');
    expect(body).toBe(expectedSseReplay);
  });

  it.each([
    {
      name: 'invalid JSON',
      headers: new Headers({ 'Idempotency-Key': 'demo-create-001', 'Expected-Version': '0' }),
      body: '{',
      expected: {
        error: { code: 'INVALID_JSON', message: 'A JSON request body is required.' },
      },
    },
    {
      name: 'invalid body',
      headers: new Headers({ 'Idempotency-Key': 'demo-create-001', 'Expected-Version': '0' }),
      body: JSON.stringify({ sourceKind: 'gitlab' }),
      expected: {
        error: { code: 'INVALID_BODY', message: 'The demo verification body is invalid.' },
      },
    },
    {
      name: 'missing idempotency key',
      headers: new Headers({ 'Expected-Version': '0' }),
      body: JSON.stringify({ sourceKind: 'demo' }),
      expected: {
        error: { code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'Idempotency-Key is required' },
      },
    },
    {
      name: 'missing expected version',
      headers: new Headers({ 'Idempotency-Key': 'demo-create-001' }),
      body: JSON.stringify({ sourceKind: 'demo' }),
      expected: {
        error: {
          code: 'EXPECTED_VERSION_REQUIRED',
          message: 'Expected-Version must be a non-negative integer',
        },
      },
    },
  ])('preserves the exact $name error envelope', async ({ headers, body, expected }) => {
    const { createVerification } = await loadRouteHandlers();
    const response = await createVerification(
      new Request('http://specproof.test/api/demo/verifications', {
        method: 'POST',
        headers,
        body,
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual(expected);
  });

  it.each(['not-found', ''])(
    'returns the exact unknown-run fixture envelope for %j',
    async (runId) => {
      const { getRun } = await loadRouteHandlers();
      const response = await getRun(
        new Request(`http://specproof.test/api/demo/runs/${runId}`),
        params(runId),
      );

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toEqual({
        error: { code: 'RUN_NOT_FOUND', message: 'The requested run does not exist.' },
      });
    },
  );

  it('does not evaluate fixture code and returns the exact safe JSON 404 in live mode', async () => {
    const fixtureModuleFactory = vi.fn(() => {
      throw new Error('demo-fixtures must not be evaluated in live mode');
    });
    vi.doMock('@/server/demo-fixtures', fixtureModuleFactory);
    const { createVerification, getRun, getRunEvents } = await loadRouteHandlers('live');

    const responses = await Promise.all([
      createVerification(
        new Request('http://specproof.test/api/demo/verifications', { method: 'POST' }),
      ),
      getRun(
        new Request('http://specproof.test/api/demo/runs/demo-password-reset'),
        params('demo-password-reset'),
      ),
      getRunEvents(
        new Request('http://specproof.test/api/demo/runs/demo-password-reset/events'),
        params('demo-password-reset'),
      ),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toBe('application/json');
      expect(response.headers.get('cache-control')).toBe('no-store');
      await expect(response.json()).resolves.toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'The requested resource was not found.',
        },
      });
    }
    expect(fixtureModuleFactory).not.toHaveBeenCalled();
  });
});
