# SpecProof Superdesign Flow Audit

## Status

The approved Results anchor and all 14 approved flow prompts were generated on the canonical Superdesign canvas. The generated HTML is a structural and interaction reference, not production source code.

The user approved the refined direction, all 14 prompts, the complete flow, and production implementation on 17 July 2026. The guided Next.js implementation now exists, and `.superdesign/init/` is refreshed mechanically from its current source through `.superdesign/refresh-init.mjs` for every future reproduction or branch design.

The following order is authoritative for implementation:

1. `.superdesign/design-system.md`
2. `.superdesign/globals.css`
3. `.superdesign/flow-pages.json`
4. This audit
5. Generated HTML snapshots

When a generated snapshot conflicts with an earlier item, the earlier item wins.

## Cross-flow production corrections

- Keep the persistent lifecycle exactly `Project → Intent → Plan → Verify → Resolve → Report` on every in-run screen. Never substitute substeps for the stage rail.
- Keep the password-reset fixture coherent: FastAPI, Python 3.11, Pytest, SQLite, `app/auth.py`, `app/models.py`, and `tests/test_password_reset_generated.py`. Remove invented TypeScript, JavaScript, Prisma, Jest, and npm artifacts.
- Use deterministic evidence language. Remove unsupported claims such as “cryptographic evidence,” “OWASP ASVS match,” or “security scans passed” unless a persisted artifact proves them.
- Describe the real cloud boundary: encrypted ingestion and artifacts, isolated offline execution, no repository write before explicit PR publication, and retention-based deletion. Do not claim that code never leaves the user environment.
- Use only approved tokens. Remove decorative shadows, rounded cards/avatars/progress bars, gradients, shimmer, continuous pulse, and unapproved Tailwind/GitHub semantic colors.
- Green is reserved for executed requirement evidence. User acceptance, connectivity, operational readiness, permissions, and expected behavior use neutral, cobalt, or amber semantics.
- Every locked stage includes a readable prerequisite. Every current stage uses `aria-current="step"`; the rail is an ordered list.
- In-run headers always show project, repository, branch, pinned commit, version, autosave, and `Save & exit`. The right rail remains the stable Verification Brief.
- Alternate states described by the prompts must be implemented as real fixture states with accessible controls, not as decorative reference text.
- All dominant actions are 48px, uniquely cobalt, keyboard reachable, and guarded by real state rather than visual-only disabling.

## Screen findings

### 01 — Dashboard: First Verification

Usable structure: one dominant `Start verification` action, secondary demo path, simple lifecycle, and no empty analytics.

Corrections:

- Restore the approved promise, “Prove the code matches the request.”
- Requirements come from the confirmed request, not from scanning code.
- Replace the inaccurate local-only/privacy language with the real encrypted cloud and sandbox boundary.
- Remove the panel shadow and circular account treatment.

### 02 — Dashboard: Resume and Needs Attention

Corrections:

- Sort cards as waiting for input/system error, running, draft, then completed.
- Route `Review 2 unmet requirements` to Results/Resolve, not Live Verification.
- Use `Reports`, the 56px shell, and the standard help/account controls.
- System error must say no requirement conclusion was reached, what was preserved, and the recommended recovery.
- Remove rounded progress/avatar treatments, shadows, and pulsing status decoration.

### 03 — Project: Connect Repository

Usable structure: three sources, progressive GitHub fields, pinning notice, one `Import repository` action, and all six stages.

Corrections:

- Add readable prerequisites, ordered-list semantics, and `aria-current`.
- Complete the header and Verification Brief metadata/boundary fields.
- Remove duplicate `Save & exit` and undefined semantic variables.

### 04 — Project: Imported and Pinned

Corrections:

- Restore missing Resolve and Report stages.
- Restore branch, commit, run version, autosave, and the standard Verification Brief.
- Import errors must name the cause, preserved work, recommended action, and alternatives.
- Explain that normal verification never writes the repository; separately confirmed PR publication may create a branch.
- Remove rounded tags and operational-success green.

### 05 — Intent: Describe the Feature

Usable structure: exact intent, five collapsed context types, one `Generate requirements` action, autosave, and completed Project/current Intent.

Corrections:

- Add locked-stage prerequisites and complete Verification Brief data.
- Allow vertical textarea resizing.
- Implement empty, insufficient-input, generation-running, preserved-input failure, and retry states.

### 06 — Intent: Review Requirements

The generated visual gate is functionally broken: an anchor uses a fake `disabled` attribute and retains `pointer-events-none` after the requirement decision.

Corrections:

- Use a real button whose disabled state is derived from unresolved decisions.
- Keep it inactive for pointer and keyboard users until every inferred item is resolved.
- Acceptance is a user-contract state, not green verified evidence.
- Keep canonical stage names and readable prerequisites.

### 07 — Plan: Authorize Verification

Usable structure: summary counts, warning/blocker separation, repository boundary, and one `Run verification in sandbox` action.

Corrections:

- Provide complete relevant files, existing evidence, missing evidence, generated test, exact Pytest command, fixture data, and security notes for all four requirements.
- Replace npm commands with the pinned Python/Pytest adapter command.
- Do not show permissions as approved before authorization.
- Remove green operational/readiness treatments and repair broken disclosure targets.

### 08 — Verify: Live Verification

Usable structure: background-job framing, authoritative phases, existing tests `14/14`, safe leave/resume language, partial settled results, and optional test/activity disclosures.

Corrections:

- Use Python/Pytest generated tests and repository paths.
- Implement connecting, live, reconnecting, replaying, polling fallback, waiting-for-input, cancel, cancelled, completed, and system-error states.
- A system error explicitly reaches no requirement conclusion.
- Connection status uses cobalt/neutral, never green.
- Remove gradients, shimmer, endless pulse/spin, and ensure reduced-motion behavior.

### Results anchor

Approved reference: exact `14/14`, `2/4`, `2 of 4`, `50%`, two verified and two unmet requirements, Resolve needs attention, stable Verification Brief, and one `Review first unmet requirement` action.

### 09 — Resolve: Failed Requirement Evidence

Usable content: expected/actual behavior, four reproduction steps, missing consumed-token-state explanation, main fix action, and partial-report escape.

Corrections:

- Restore the six-stage rail and direct continuity from Results.
- Use Python/FastAPI/Pytest files and code.
- Populate all five evidence panels, including the generated failing test and normalized logs.
- Visually label deterministic runtime evidence, model explanation, and user-edited requirement language.
- Implement accessible tab roles, selection, panels, and keyboard behavior.
- Expected language is not green proof. The dominant button remains 48px.

### 10 — Resolve: Review Fix Proposal

Corrections:

- Use the coherent Python persistence repair and affected files.
- Describe an isolated filesystem overlay, not a temporary Git branch in the sandbox.
- Remove unsupported OWASP claims.
- Keep `Verified pull request` unavailable until full reverification succeeds.
- Implement analysis-running, generation failure, customizable scope, and partial-report states.

### 11 — Resolve: Patch Review

Corrections:

- Use Python/SQLite changes and a real non-placeholder patch hash.
- Render side-by-side diff on wide desktop with unified fallback below the breakpoint.
- Add patch application, conflict, migration warning, sandbox error, and preserved-work recovery states.
- Repository remains unchanged and no Git credentials enter the sandbox.

### 12 — Resolve: Reverification Complete

Usable structure: `4 of 4`, `100%`, `14/14`, `4/4`, zero regressions, before/after evidence, and one `View verified report` action.

Corrections:

- Use only approved diff colors and exact evidence labels.
- Implement continued failure, inconclusive, regression, and system-error outcomes as real mutually exclusive states.

### 13 — Report: Immutable Verification Report

Corrections:

- Use the configured OpenAI model and prompt versions, contract version, source/test/patch hashes, base and verified SHAs, runner digest, exact commands, and current fixture timestamp.
- Remove invented Llama model/version and stale 2024 identifiers.
- Say that the next action creates a separately confirmed branch and PR; never imply a direct source-branch push.
- Implement verified and partial report variants. A partial report cannot expose verified PR publication.
- Keep report approval/rejection secondary to the report’s single evidence-derived next action.

### 14 — Report: Publish Verified Pull Request

Usable structure: exact destination, base branch/SHA, proposed branch, summary, no-direct-push boundary, one publication action, and branch-drift warning.

Corrections:

- Verify the current base SHA immediately before publication.
- Request only the minimum GitHub App permissions actually needed.
- Remove unexecuted “security scans passed” claims.
- Implement authorization required/revoked, creating, retryable failure, duplicate/idempotent publication, success, and branch-drift reapplication/reverification states.

## Approval boundary

Production UI implementation may begin only after the user approves the complete Superdesign flow direction. The production implementation must satisfy every correction above before it can be considered faithful to the approved design system.
