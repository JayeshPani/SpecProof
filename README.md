# SpecProof

SpecProof is a guided verification workspace for proving that software matches a confirmed request. The persistent journey is exactly:

`Project → Intent → Plan → Verify → Resolve → Report`

The repository contains a production-oriented foundation and a complete deterministic acceptance journey for the password-reset sample: existing tests `14/14`, generated tests `2/4`, `50%` intent coverage, sandbox repair, reverification to `4/4`, immutable report, and verified pull-request confirmation.

## Workspace

- `apps/web` — Next.js 16 application, guided UI, demo BFF, and resumable SSE fixture.
- `packages/contracts` — Zod 4 schemas, deterministic coverage, workflow/version invariants, mutation envelopes, and provider interfaces.
- `packages/database` — Prisma/PostgreSQL product-state and provenance model.
- `packages/agent` — manager-controlled OpenAI Agents SDK stage definitions.
- `packages/source-provider` — GitHub/ZIP/demo immutable source adapters.
- `packages/sandbox` — disposable offline execution boundary.
- `packages/test-adapter` — supported Python and Node repository/test detection.
- `packages/report` — deterministic report artifacts and provenance boundary.
- `packages/publisher` — verified-report, drift, and idempotency publication guards.
- `infra` — AWS CDK for VPC, ECS/Fargate, RDS, S3, Step Functions Standard, KMS, logs, and alarms.
- `.superdesign` — approved design system, 14-screen flow, audit, HTML references, and post-implementation UI context.

## Local start

Requirements: Node.js 22+, pnpm 10.15.1.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. The first-use dashboard begins the guided flow. The approved partial-result anchor is at `/demo/results`; `/demo/intent-review` demonstrates a real decision gate.

Useful fixture endpoints:

```text
POST /api/demo/verifications
GET  /api/demo/runs/demo-password-reset
GET  /api/demo/runs/demo-password-reset/events
```

Demo mutations require `Idempotency-Key` and `Expected-Version`. The SSE endpoint supports `Last-Event-ID` replay.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

The browser suite exercises the complete password-reset journey in Chromium and verifies the
desktop handoff for mobile patch approval. Install the local browser runtime once with
`pnpm --filter @specproof/web exec playwright install chromium` if Playwright has not already
provisioned it.

Infrastructure is synthesized, never deployed, by:

```bash
pnpm --filter @specproof/infra synth
```

## Production boundaries

- Coverage and verified eligibility are derived from confirmed in-scope results and deterministic evidence; models cannot set them.
- Dependency preparation and test execution have different permission types. Test execution is offline.
- Source is pinned to a commit SHA or content digest; runners receive no GitHub, AWS, database, or publishing credentials.
- Normal verification never writes to a repository. Publishing is a distinct, idempotent, drift-checked control-plane action.
- Infrastructure failures never become requirement outcomes.

The AWS stack is not deployed and the local journey intentionally uses deterministic fixtures. Live GitHub installation, AWS credentials, database migrations against a provisioned environment, OpenAI API execution, PDF signing, and PR creation require environment configuration and deployment review before they are enabled.
