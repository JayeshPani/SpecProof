# @specproof/database

Prisma/PostgreSQL persistence for SpecProof's individual-developer SaaS. The
schema keeps mutable account/project state separate from immutable verification
inputs and evidence.

## Data boundaries

- `User`, `Account`, and `Session` provide product authentication. Repository
  access is represented by `SourceConnection`; GitHub App installation IDs are
  stored, but installation tokens are never persisted.
- Email identifiers are normalized to lowercase Unicode form at the auth
  boundary before storage, so uniqueness does not depend on a database extension.
- `SourceSnapshot`, `IntentContract`, `VerificationPlan`, `GeneratedTestSet`,
  `VerificationRun`, `FixAttempt`, `Report`, and `Publication` are versioned and
  retain project-scoped predecessor links. Unique predecessor keys and migration
  triggers enforce one successor, no self-reference, and contiguous versions.
- `VerificationDraft` is the durable guided-journey aggregate. It records the
  current and actionable stage, workflow status, autosave revision, journey
  version, and whether Resolve is pending, skipped, needs attention, active, or
  resolved. A partial unique index allows one current journey per project.
- `RunEvent`, `FindingEvidence`, `ProvenanceRecord`, and `AuditEvent` are
  append-only. `RunEvent.id` is globally monotonic and `(runId, sequence)` makes
  resumable event replay deterministic.
- Large source bundles, logs, generated tests, patches, diffs, and report files
  live in S3. `Artifact` stores their digest, encryption, and retention metadata;
  typed references use `(artifactId, projectId)` foreign keys. The fallback
  `ArtifactLink` is guarded by a trigger that checks the target subject exists in
  the same project.
- Every finding carries the exact contract pinned by its run. Coverage is
  derived from every confirmed `in_scope` requirement in that contract, with
  exactly one persisted result per requirement; a smaller or substituted
  denominator cannot produce a report.

## Enforced in PostgreSQL

The checked-in initial migration contains the invariants Prisma cannot model:

- composite foreign keys prevent runs, findings, reports, publications, source
  ownership, artifacts, human decisions, and project idempotency actors from
  crossing projects or individual-project ownership boundaries;
- check constraints enforce source-kind metadata, exact seven/90-day retention
  windows, no expiry/deletion before retention, valid coverage numerators,
  terminal run result snapshots, and report artifacts;
- a verified report requires full positive coverage, regression success, matching
  terminal-run values, one persisted finding per coverage condition, HTML/PDF/
  signed JSON artifacts of the correct kind, and a non-empty signature;
- a successful publication requires a coherent verified report/run, the GitHub
  connection pinned by the run snapshot, expected/checked SHAs pinned in both
  no-drift and drift paths, provenance for the verified commit, and a new fully
  verified run after branch drift;
- multiple reverification runs can attach directly to one fix. A serialized
  trigger requires attempt numbers to be contiguous and the fix to be applied;
- immutable/versioned evidence and append-only event, finding, report,
  provenance, artifact-link, and audit tables reject `UPDATE` and `DELETE`;
- terminal verification-run rows and successful publication rows reject every
  later update, freezing result evidence, verification basis, and remote PR
  identity;
- mutable rows carry `revision` and `updatedAt`. Update triggers require revision
  to increment by exactly one.

The normal application role must never own or disable these triggers. Retention
cleanup soft-deletes S3-backed `Artifact` rows; exceptional legal deletion of
immutable metadata requires a separately audited maintenance migration.

## Optimistic writes

Repository methods must include the caller's expected revision and increment it
in the same statement, for example `WHERE id = ? AND revision = ?` with
`revision = revision + 1`. A zero-row update is a version conflict. The database
trigger also rejects stale clients that try to write a fixed old revision.

## Still service-enforced

The database deliberately does not attempt to enforce:

- user authorization/RLS policy; every query is scoped by the authenticated user
  in the control plane, while composite keys provide defense-in-depth coherence;
- the complete legal stage-transition graph and downstream version-fork notice;
- cryptographic validation of the stored KMS signature, S3 bytes, or content hash;
- GitHub remote state and webhook authenticity;
- allocation of per-run event sequence numbers and idempotency leases, which must
  happen inside serializable transactions;
- execution of retention cleanup in S3. The database only bounds the persisted
  retention deadline.

## Commands

From the workspace root:

```sh
pnpm --filter @specproof/database prisma:validate
pnpm --filter @specproof/database prisma:generate
pnpm --filter @specproof/database prisma:migrate:deploy
pnpm --filter @specproof/database test
DATABASE_URL=postgresql://... pnpm --filter @specproof/database test:migration
```

Do not regenerate the checked-in migration from the Prisma datamodel alone: its
second half contains hand-authored checks and triggers. Add future changes as a
new migration and preserve the invariant tests.

Runtime configuration requires `DATABASE_URL`. Production should point this at
the approved application or migration endpoint for the current command.
