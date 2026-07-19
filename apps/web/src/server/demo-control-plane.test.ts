import { describe, expect, it } from 'vitest';

import {
  ApiValidationError,
  DEMO_RUN_EVENTS,
  formatServerSentEvents,
  parseDemoMutationEnvelope,
  replayDemoEvents,
} from './demo-control-plane';

describe('demo BFF control plane', () => {
  it('requires an idempotency key and expected version for every mutation', () => {
    expect(() =>
      parseDemoMutationEnvelope(new Headers(), {
        userId: 'user-demo',
        projectId: 'project-demo',
      }),
    ).toThrowError(ApiValidationError);

    const envelope = parseDemoMutationEnvelope(
      new Headers({ 'idempotency-key': 'create-demo-001', 'expected-version': '0' }),
      { userId: 'user-demo', projectId: 'project-demo' },
    );

    expect(envelope.idempotencyKey).toBe('create-demo-001');
    expect(envelope.expectedVersion).toBe(0);
    expect(envelope.authorization.permissions).toEqual(['read', 'write']);
  });

  it('replays only events after Last-Event-ID without duplicates', () => {
    const replay = replayDemoEvents('3');

    expect(replay.events.map((event) => event.id)).toEqual([4, 5, 6]);
    expect(replay.nextLastEventId).toBe(6);
  });

  it('rejects malformed Last-Event-ID values', () => {
    expect(() => replayDemoEvents('-1')).toThrowError(ApiValidationError);
    expect(() => replayDemoEvents('not-a-number')).toThrowError(ApiValidationError);
  });

  it('formats a safe resumable SSE stream', () => {
    const stream = formatServerSentEvents(DEMO_RUN_EVENTS.slice(0, 2));

    expect(stream).toContain('id: 1');
    expect(stream).toContain('event: run-event');
    expect(stream).not.toMatch(/"password"\s*:|authorization|github[_-]?token|bearer\s+[a-z0-9]/i);
  });
});
