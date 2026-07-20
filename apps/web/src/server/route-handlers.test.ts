import { afterEach, describe, expect, it, vi } from 'vitest';

const params = (runId: string) => ({ params: Promise.resolve({ runId }) });

async function loadRouteHandlers() {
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
    await expect(response.json()).resolves.toMatchObject({
      data: { currentStage: 'project', version: 1 },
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
    await expect(response.json()).resolves.toMatchObject({
      data: {
        pinnedCommit: 'c19e5b2',
        existingTests: { passed: 14, total: 14 },
        generatedTests: { passed: 2, total: 4 },
        coverage: { verified: 2, totalInScope: 4, percentage: 50 },
      },
    });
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

    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('x-last-event-id')).toBe('6');
    expect(body).not.toContain('id: 3');
    expect(body).toContain('id: 4');
    expect(body).toContain('id: 6');
  });

  it('does not leak the fixture for unknown run IDs', async () => {
    const { getRun } = await loadRouteHandlers();
    const response = await getRun(
      new Request('http://specproof.test/api/demo/runs/not-found'),
      params('not-found'),
    );
    expect(response.status).toBe(404);
  });

  it('returns the exact safe JSON 404 for every demo route group in live mode', async () => {
    vi.stubEnv('SPECPROOF_RUNTIME_MODE', 'live');
    vi.stubEnv('SPECPROOF_ENVIRONMENT', 'staging');
    const { createVerification, getRun, getRunEvents } = await loadRouteHandlers();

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
      expect(response.headers.get('content-type')).toContain('application/json');
      await expect(response.json()).resolves.toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'The requested resource was not found.',
        },
      });
    }
  });
});
