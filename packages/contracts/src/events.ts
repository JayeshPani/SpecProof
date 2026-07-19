import { RunEventSchema, type RunEvent } from './schemas.js';

export class RunEventReplayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RunEventReplayError';
  }
}

export function deduplicateRunEvents(events: readonly RunEvent[]): readonly RunEvent[] {
  const result: RunEvent[] = [];
  const byId = new Map<number, RunEvent>();
  let runId: string | undefined;

  for (const candidate of events) {
    const event = RunEventSchema.parse(candidate);
    runId ??= event.runId;
    if (event.runId !== runId) {
      throw new RunEventReplayError('Run-event replay cannot contain events from multiple runs');
    }

    const existing = byId.get(event.id);
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(event)) {
        throw new RunEventReplayError(
          `Conflicting payloads were received for event ID ${event.id}`,
        );
      }
      continue;
    }

    byId.set(event.id, event);
    result.push(event);
  }

  return result;
}

export function assertMonotonicRunEvents(events: readonly RunEvent[]): void {
  let previousId = 0;
  let runId: string | undefined;

  for (const candidate of events) {
    const event = RunEventSchema.parse(candidate);
    runId ??= event.runId;
    if (event.runId !== runId) {
      throw new RunEventReplayError('A monotonic event stream cannot cross run boundaries');
    }
    if (event.id <= previousId) {
      throw new RunEventReplayError('Run-event IDs must be strictly monotonic');
    }
    previousId = event.id;
  }
}

export interface RunEventReplay {
  readonly events: readonly RunEvent[];
  readonly nextLastEventId: number;
}

export function replayRunEvents(events: readonly RunEvent[], lastEventId: number): RunEventReplay {
  if (!Number.isInteger(lastEventId) || lastEventId < 0) {
    throw new RunEventReplayError('Last-Event-ID must be a non-negative integer');
  }

  const deduplicated = deduplicateRunEvents(events);
  assertMonotonicRunEvents(deduplicated);
  const replay = deduplicated.filter((event) => event.id > lastEventId);

  return {
    events: replay,
    nextLastEventId: replay.at(-1)?.id ?? lastEventId,
  };
}
