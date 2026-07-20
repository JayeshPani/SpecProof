# SpecProof

SpecProof is a guided, fixture-backed interactive prototype for answering one practical question:
does the code actually match the confirmed request?

The judging journey is a deterministic demo workspace. It walks one developer through:

`Project → Intent → Plan → Verify → Resolve → Report`

The sample password-reset run starts with existing tests at `14/14`, finds only `2/4`
requirement checks satisfied and `50%` intent coverage, presents reproducible evidence, applies a
simulated sandbox repair, reverifies to `4/4` and `100%`, then shows an immutable demo report and a
simulated pull-request outcome. Every screen that represents fixture behavior is labeled **Demo
workspace — deterministic sample evidence**.

## Judging path

1. Open `PUBLIC_DEMO_URL` at `/`.
2. Select **Start verification**.
3. Use the demonstration repository and follow the one dominant action on each screen.
4. At intent review, remove the inferred requirement before confirming four requirements.
5. Continue through the partial result, evidence, repair, reverification, report, and simulated PR.

The complete click path and narration are in [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md). Submission
copy and final owner checks are in [docs/DEVPOST.md](docs/DEVPOST.md) and
[docs/SUBMISSION-CHECKLIST.md](docs/SUBMISSION-CHECKLIST.md).

## Local start

Requirements: Node.js 22+, pnpm 10.15.1.

```bash
pnpm install --frozen-lockfile
SPECPROOF_RUNTIME_MODE=fixture \
SPECPROOF_ENVIRONMENT=local \
APP_URL=http://localhost:3000 \
pnpm dev
```

Open `http://localhost:3000`. The defining partial-result screen is `/demo/results`; the intent
decision gate is `/demo/intent-review`. Fixture API examples are documented in
[docs/demo-api.md](docs/demo-api.md).

Fixture-mode Vercel deployments use `SPECPROOF_RUNTIME_MODE=fixture` and
`SPECPROOF_ENVIRONMENT=staging`. Live-only credentials must not be configured on that project.

## Verification

Run the same workspace checks used by CI:

```bash
pnpm format:check
pnpm verify
SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging APP_URL=http://localhost:3000 pnpm --filter @specproof/web build
SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging pnpm test:e2e
pnpm --filter @specproof/infra synth
pnpm audit --audit-level high
```

The PostgreSQL migration gate requires PostgreSQL 17 and an isolated test database:

```bash
DATABASE_URL=postgresql://specproof:specproof@127.0.0.1:5432/specproof pnpm --filter @specproof/database prisma:migrate:deploy
DATABASE_URL=postgresql://specproof:specproof@127.0.0.1:5432/specproof pnpm --filter @specproof/database test:migration
```

Install the browser runtime once when needed:

```bash
pnpm --filter @specproof/web exec playwright install chromium
```

## Architecture

- `apps/web` — Next.js application, approved guided UI, fixture BFF, health endpoint, and resumable
  SSE sample.
- `packages/contracts` — Zod schemas, deterministic coverage calculation, version invariants, and
  integration interfaces.
- `packages/database` — Prisma/PostgreSQL durable-state and provenance schema.
- `packages/agent` — bounded OpenAI Agents SDK stage definitions; the demo does not invoke them.
- `packages/source-provider`, `packages/sandbox`, `packages/test-adapter`, `packages/report`, and
  `packages/publisher` — production boundaries plus deterministic test implementations.
- `infra` — synthesizable AWS CDK design for RDS, S3, Step Functions, isolated Fargate tasks, KMS,
  logs, and alarms; it is not deployed for the public demo.

The interactive submission intentionally uses fixture routes and deterministic sample evidence so
judges can complete the full workflow reliably without repository or cloud credentials.

## Security boundaries

- Coverage and verified eligibility are computed deterministically from confirmed in-scope
  conditions; a model cannot set coverage.
- The fixture deployment fails configuration validation if a live-only credential is present.
- Demo APIs are unavailable in live runtime mode.
- The production design pins source inputs, separates dependency acquisition from offline test
  execution, and keeps GitHub/AWS/database credentials out of repository runners.
- Repository publication is a separate, explicit, version-bound action in the production design.
- Security headers apply to every application response. Reports and source code are never made
  public by the prototype.

See [SECURITY.md](SECURITY.md) for private vulnerability reporting.

## Current limitations

This public submission is **not a live production SaaS**. GitHub OAuth/App installation, real
repository or ZIP execution, OpenAI-backed analysis, AWS sandbox execution, KMS report signing,
PDF evidence, and real branch/pull-request publication are not active in the deployed prototype.
The report and PR result in the demo are deterministic simulations. Organizations, billing,
arbitrary Dockerfiles, unlocked dependencies, external services, networked tests, and binary patch
publication are outside v1 scope.

## Production roadmap

The next delivery track connects authenticated server records to real GitHub/ZIP ingestion, the
seven bounded agent stages, Step Functions Standard, credential-free Fargate runners, immutable S3
artifacts, deterministic Chromium reports with KMS-signed evidence, drift-checked GitHub
publication, and separate staging/production AWS accounts in `ap-south-1`. Promotion remains gated
by adversarial AI evals, sandbox security review, WCAG 2.2 AA review, load tests, vulnerability
scans, alarms, cleanup verification, and a restore rehearsal.

## License

[MIT](LICENSE) © 2026 Jayesh Pani.
