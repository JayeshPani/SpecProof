# Deterministic demo BFF

These endpoints exercise the same mutation and event-replay boundaries without external side effects.

## Create a draft

`POST /api/demo/verifications`

Required headers:

- `Idempotency-Key`
- `Expected-Version` (non-negative integer)

Body:

```json
{ "sourceKind": "demo" }
```

The response creates only a fixture representation and returns the next guided URL.

## Read the authoritative fixture run

`GET /api/demo/runs/demo-password-reset`

Returns the pinned commit, run/contract versions, exact test counts, deterministic coverage, requirement outcome counts, and current next action.

## Resume events

`GET /api/demo/runs/demo-password-reset/events`

Use `Last-Event-ID` to replay only later events. Responses use `text/event-stream`, monotonic IDs, a retry hint, safe messages, and `X-Last-Event-ID`. Unknown run IDs return `404`; malformed replay cursors return `400`.
