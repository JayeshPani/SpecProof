# SpecProof — Devpost submission copy

## Tagline

Turn a software request into reproducible proof that the code actually satisfies it.

## The problem

A green test suite does not prove a feature matches what a developer or product owner asked for.
Requirements are scattered across prose, important conditions remain implicit, and failures are
often reduced to raw logs. Developers must decide what to test, which evidence matters, and whether
a proposed repair is safe—usually across several disconnected tools.

## The solution

SpecProof is a guided verification workspace with one clear next action at a time. It converts a
confirmed intent into a versioned plan, maps evidence to each requirement, separates system errors
from requirement failures, explains a safe repair, reverifies every check, and produces an immutable
report. Coverage is deterministic: verified required conditions divided by confirmed in-scope
conditions.

## Six-stage journey

`Project → Intent → Plan → Verify → Resolve → Report`

Machine work—importing, mapping, generating tests, executing, repairing, and publishing—appears as
progress within these six human checkpoints. Completed stages remain reviewable, and editing an
upstream decision creates a new version instead of destroying prior evidence.

## Key innovation

SpecProof treats intent as a versioned verification contract rather than asking a model for a
confidence score. Models may propose requirements, tests, findings, and repairs, but cannot compute
coverage or perform external side effects. Requirement status comes from deterministic evidence,
and infrastructure failures never become false product failures.

## How it was built

The prototype is a TypeScript/pnpm monorepo with a Next.js 16 workspace, shared Zod contracts,
Prisma/PostgreSQL state, resumable SSE semantics, Playwright journeys, and AWS CDK for the planned
production boundary. The calm technical interface follows a Superdesign-authored system with a
persistent six-stage rail, visible verification basis, explicit approvals, accessible focus states,
and responsive monitoring.

The production design uses GitHub App-scoped source access, immutable snapshots, Step Functions
Standard, separate dependency-acquisition and offline Fargate execution tasks, S3 artifacts, and
KMS-signed reports. Those live integrations are intentionally not enabled in the public demo.

## Challenges

- Preserving a simple six-stage mental model while representing long-running and partial work.
- Preventing “AI said pass” from becoming a verification result.
- Making partial failure useful: existing tests can remain green while intent coverage is only 50%.
- Designing approval, versioning, reconnection, drift, and provenance before adding live side
  effects.
- Keeping the deadline demo immersive while disclosing every deterministic simulation honestly.

## Accomplishments

- A complete guided password-reset journey from project selection to a verified report.
- Existing tests `14/14`, generated acceptance tests `2/4`, and deterministic `50%` coverage.
- Deep evidence for token reuse and old-link invalidation.
- Explicit sandbox repair approval, normalized diff review, `4/4` reverification, and `100%`
  coverage.
- A fixture/live runtime boundary, resumable event replay, version invariants, and production-grade
  architecture contracts.
- Automated unit, contract, migration, infrastructure, accessibility, and Playwright checks.

## What we learned

The most valuable AI developer tools do not hide uncertainty. They make the verification basis,
unsettled evidence, user decisions, and safe next action legible. Designing provenance and
side-effect boundaries early also made the frontend flow clearer: users approve decisions, while
bounded systems perform and record work.

## What is next

Connect GitHub OAuth and a narrowly scoped GitHub App, direct ZIP ingestion, the seven structured
OpenAI agent stages, isolated AWS execution, deterministic Chromium PDF generation, KMS-signed JSON
evidence, drift-checked pull-request publication, and authenticated project history. Staging must
pass security, accessibility, load, adversarial-eval, cleanup, and restore gates before production.

## Judging instructions

1. Open the public demo at `/` and choose **Start verification**.
2. Select the demonstration repository and continue to intent review.
3. Resolve the inferred-requirement decision, approve the plan, and inspect the `14/14`, `2/4`,
   `50%` partial result.
4. Open the failure evidence, generate and approve the deterministic sandbox repair, and inspect
   the diff.
5. Reverify to `4/4` and `100%`, open the report, then complete the simulated PR outcome.

The walkthrough takes about three minutes. A precise narration is in `docs/DEMO-SCRIPT.md`.

## Fixture disclosure

The submission is an explicitly labeled deterministic prototype. GitHub connection, code
execution, AI analysis, repair execution, report signing, and PR publication are simulated with
sample evidence. No claim is made that the public deployment is the live production SaaS. The
production architecture is implemented as contracts, state, and synthesizable infrastructure, but
requires owner-controlled cloud and provider configuration plus release-gate review.

## Final release checklist

- `PUBLIC_DEMO_URL` — set to the verified public Vercel deployment.
- `PUBLIC_REPOSITORY_URL` — set to the public repository at the submitted commit.
- Confirm both values appear in Devpost rather than placeholder or invented links.
- Attach three to five final screenshots and the recorded 2–3 minute walkthrough.
- Confirm the submitted revision has passing CI and the fixture disclosure remains visible.
