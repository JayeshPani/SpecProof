import { describe, expect, it } from 'vitest';

import {
  assertMonotonicRunEvents,
  deduplicateRunEvents,
  replayRunEvents,
  type RunEvent,
} from '../src/index.js';

describe('run-event replay', () => {
  it('deduplicates identical replayed events and advances the cursor', () => {
    const events = [event(1), event(2), event(2), event(3)];

    expect(deduplicateRunEvents(events).map(({ id }) => id)).toEqual([1, 2, 3]);
    expect(replayRunEvents(events, 1)).toMatchObject({
      events: [{ id: 2 }, { id: 3 }],
      nextLastEventId: 3,
    });
  });

  it('rejects out-of-order event streams', () => {
    expect(() => assertMonotonicRunEvents([event(2), event(1)])).toThrow(/monotonic/i);
  });

  it('rejects conflicting payloads for one monotonic ID', () => {
    expect(() =>
      deduplicateRunEvents([event(1), { ...event(1), safeMessage: 'Conflicting replay' }]),
    ).toThrow(/conflicting/i);
  });

  it('rejects cross-run replay contamination', () => {
    expect(() => replayRunEvents([event(1), { ...event(2), runId: 'run-2' }], 0)).toThrow(
      /multiple runs/i,
    );
  });
});

function event(id: number): RunEvent {
  return {
    id,
    runId: 'run-1',
    phase: 'verification',
    status: 'running',
    safeMessage: `Event ${id}`,
    timestamp: `2026-07-17T10:00:0${id}.000Z`,
  };
}
