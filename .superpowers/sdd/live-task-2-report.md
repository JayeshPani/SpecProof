# Live Task 2 Implementation Report

## Status

`DONE_WITH_CONCERNS`

Runtime contracts and the PostgreSQL/Prisma durable-state additions are implemented and all required package verification commands pass. The PostgreSQL 17 migration smoke was not run because no PostgreSQL 17 server or cached Docker image was available locally.

## Changed files

- `packages/contracts/src/index.ts` — exports the live runtime contracts.
- `packages/contracts/src/runtime.ts` — adds strict Zod schemas and inferred public types for runtime/environment selection, GitHub installation and repository permission data, multipart ZIP uploads, source imports, phase envelopes, KMS signatures, and GitHub publication results.
- `packages/contracts/tests/runtime-contracts.test.ts` — positive, negative, strictness, versioning, and infrastructure/application-outcome separation tests.
- `packages/database/prisma/schema.prisma` — adds supporting enums and the `GitHubInstallation`, `UploadSession`, `WebhookDelivery`, and `WorkflowPhaseAttempt` models plus tenant-coherent relations.
- `packages/database/prisma/migrations/20260719000100_live_runtime_durable_state/migration.sql` — forward-only tables, enums, keys, checks, indexes, and transition/immutability triggers.
- `packages/database/tests/schema-invariants.test.ts` — asserts the new models, composite relations, SQL checks, and trigger protections.
- `packages/database/tests/migration-smoke.sql` — adds valid runtime-state inserts and expected failures for cross-owner uploads, invalid completions, duplicate deliveries, mismatched run/project attempts, and terminal attempt mutation.
- `.superpowers/sdd/live-task-2-report.md` — this implementation report.

`pnpm-lock.yaml` was not modified.

## Red/green evidence

### Contracts

- RED: `pnpm --filter @specproof/contracts exec vitest run tests/runtime-contracts.test.ts`
  - Result: 6 tests failed as expected because `RuntimeModeSchema`, `GitHubInstallationCallbackSchema`, `MultipartZipUploadInitiationSchema`, `SourceImportResultSchema`, `PhaseInputEnvelopeSchema`, and `KmsReportSignatureMetadataSchema` were not exported.
- GREEN: `pnpm --filter @specproof/contracts exec vitest run tests/runtime-contracts.test.ts`
  - Result: 1 test file passed; 6 tests passed.
- GREEN type boundary: `pnpm --filter @specproof/contracts typecheck`
  - Result: exit 0.

### Database

- Initial test-harness correction: the forward-migration discovery initially included `migration_lock.toml` and errored with `ENOTDIR`; the filter was corrected before recording the behavioral RED.
- RED: `pnpm --filter @specproof/database exec vitest run tests/schema-invariants.test.ts`
  - Result: 6 of 27 tests failed as expected for the four missing Prisma models and missing forward-migration constraints/triggers; the 21 existing invariant tests remained green.
- GREEN: `pnpm --filter @specproof/database test`
  - Result: 1 test file passed; 27 tests passed.
- GREEN type boundary: `pnpm --filter @specproof/database typecheck`
  - Result: exit 0.

## Required verification

- `pnpm --filter @specproof/contracts test`
  - PASS: 7 files, 44 tests.
- `pnpm --filter @specproof/contracts typecheck`
  - PASS: exit 0.
- `DATABASE_URL='postgresql://specproof:specproof@localhost:5432/specproof' pnpm --filter @specproof/database prisma:validate`
  - PASS: Prisma reported that `prisma/schema.prisma` is valid. The URL supplies required validation configuration; no connection was attempted.
- `pnpm --filter @specproof/database test`
  - PASS: 1 file, 27 tests.
- `pnpm --filter @specproof/database typecheck`
  - PASS: exit 0.
- `git diff --check`
  - PASS: no whitespace errors.

## Commit

- Implementation commit: `e15fa2314d4b94d9490ff0dcb41b1c9cd6263cb4` (`feat: add live runtime contracts and durable state`).

## Concerns

- PostgreSQL 17 migration smoke was not run. The local `psql` client is PostgreSQL 15.15, the only running PostgreSQL container is version 16, and no `postgres:17` image is cached. Accordingly, this report does not claim that `packages/database/tests/migration-smoke.sql` passed against PostgreSQL 17.
