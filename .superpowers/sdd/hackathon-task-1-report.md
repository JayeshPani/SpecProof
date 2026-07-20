# Hackathon Task 1 Implementation Report

## Status

`DONE`

The public demo now has an explicit validated fixture runtime boundary, safe live-mode demo-route behavior, honest deterministic-evidence disclosures across the full UI, production-target architecture copy, and canonical-friendly prototype metadata.

## Changed files

- `.env.example` — documents fixture/local runtime selection and leaves authentication, database, provider, storage, and AWS credentials blank.
- `apps/web/e2e/guided-journey.spec.ts` — asserts the deterministic demo label on entry and on the report checkpoint.
- `apps/web/src/app/api/demo/verifications/route.ts` — consults the shared fixture guard before dynamically importing fixture behavior.
- `apps/web/src/app/api/demo/runs/[runId]/route.ts` — consults the shared fixture guard before dynamically importing the run fixture.
- `apps/web/src/app/api/demo/runs/[runId]/events/route.ts` — consults the shared fixture guard before dynamically importing SSE fixture behavior.
- `apps/web/src/app/globals.css` — styles the persistent label, neutral disclosures, flat six-stage architecture section, and responsive header stacking using existing tokens.
- `apps/web/src/app/layout.tsx` — adds validated absolute-URL `metadataBase` handling plus honest Open Graph and Twitter prototype metadata.
- `apps/web/src/app/layout.test.ts` — covers valid and invalid `APP_URL` metadata behavior and prototype copy.
- `apps/web/src/components/demo-disclosure.tsx` — provides the reusable icon-and-text demo label and exact public-submission notice.
- `apps/web/src/components/demo-experience.test.tsx` — covers representative label placement, report/publish notices, first-use notice order, six-stage order, production architecture, and dominant-action preservation.
- `apps/web/src/components/demo-experience.tsx` — renders the shared label in both headers and adds the first-use notice and production-target lifecycle section.
- `apps/web/src/components/demo-view-content.tsx` — renders the exact deterministic-evidence notice on report and publish.
- `apps/web/src/server/demo-fixture-guard.ts` — returns the exact safe JSON 404 envelope whenever demo handlers run in live mode.
- `apps/web/src/server/demo-fixtures.ts` — isolates the existing fixture payloads and SSE implementation behind dynamic imports.
- `apps/web/src/server/route-handlers.test.ts` — preserves fixture-route coverage and proves all three live-mode route groups, including SSE, return the exact safe JSON 404.
- `apps/web/src/server/runtime-config.test.ts` — covers test defaults, missing/invalid values, forbidden fixture production, every forbidden Vercel fixture secret, and valid secret-free fixture staging.
- `apps/web/src/server/runtime-config.ts` — validates the server runtime through the shared contract schemas and fails fast on unsafe combinations.
- `.superpowers/sdd/hackathon-task-1-report.md` — records this evidence and self-review.

`pnpm-lock.yaml`, live adapter packages, database schema, infrastructure, and deployment workflow were not modified.

## RED/GREEN evidence

### RED

- Command: `pnpm --filter @specproof/web test -- apps/web/src/server/runtime-config.test.ts apps/web/src/server/route-handlers.test.ts apps/web/src/components/demo-experience.test.tsx apps/web/src/app/layout.test.ts`
- Result: exit 1; 4 test files failed and 4 passed, with 10 failed and 36 passed tests. The expected failures showed that `runtime-config` did not exist, live demo routes still returned fixture/validation behavior, metadata lacked `metadataBase`/social prototype fields, and the required labels, notices, and architecture section were absent.

### GREEN

- Command: `cd apps/web && pnpm exec vitest run src/server/runtime-config.test.ts src/server/route-handlers.test.ts src/components/demo-experience.test.tsx src/app/layout.test.ts`
- Result: exit 0; 4 test files passed and 40 tests passed.
- Verification correction: the first full typecheck exposed one test-only nullability error in the DOM-order assertion. The assertion now explicitly verifies both queried nodes before comparing them; the affected component suite passed 14/14 and the next typecheck exited 0.

## Required verification

- `pnpm --filter @specproof/web test`
  - PASS: exit 0; 8 test files passed and 65 tests passed, including automated accessibility coverage for every `DemoView`.
- `pnpm --filter @specproof/web lint`
  - PASS: exit 0; ESLint completed with `--max-warnings=0` and no output warnings/errors.
- `pnpm --filter @specproof/web typecheck`
  - PASS: exit 0; `tsc --noEmit` completed without diagnostics.
- `SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging APP_URL=http://localhost:3000 pnpm --filter @specproof/web build`
  - PASS: exit 0; Next.js 16.2.10 compiled successfully, completed TypeScript and page-data collection, and generated 19/19 static pages.
- `SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging pnpm test:e2e`
  - PASS: exit 0 after sandbox escalation; 2 Chromium tests passed in 13.3 seconds. The first sandboxed attempt could not bind `127.0.0.1:3000` and exited with `listen EPERM`; the required command was rerun unchanged outside the sandbox.
- `git diff --check`
  - PASS: exit 0 with no whitespace errors.

## Commit

- Implementation commit: `24c99476c6c543709027a00ab84bf2d1426e0d00` (`feat(web): add honest fixture submission mode`).

## Self-review

- Runtime configuration uses `RuntimeModeSchema` and `EnvironmentNameSchema`; only `NODE_ENV=test` receives `fixture`/`local` defaults.
- `fixture + production` and every named non-empty live-only secret on Vercel fixture deployments fail during server-module initialization.
- All three `/api/demo/*` route groups invoke one shared guard before their dynamic fixture import; live mode cannot evaluate or return fixture payloads.
- Fixture response bodies, mutation validation, cache headers, SSE headers, and replay cursor behavior were moved without semantic changes and remain covered.
- One shared icon-and-text label is rendered by both global and in-run headers, including their mobile stacking rules, so it covers both dashboards and every guided screen.
- The exact public-submission sentence appears below the first-use lifecycle preview and beside report/publish content.
- The new landing section follows the existing safety boundary, keeps Project → Intent → Plan → Verify → Resolve → Report order, contains every required production component, explicitly denies public-fixture execution, and adds no CTA.
- `Start verification` remains the sole cobalt action on the first-use dashboard.
- New styling uses only existing colors/tokens, square corners, 1px dividers, existing focus behavior, and existing reduced-motion behavior; no gradient, decorative shadow, or new color was added.
- Production architecture copy contains no `Firecracker` reference and does not imply current live execution.
- Metadata adds `metadataBase` only for a valid absolute `APP_URL`; Open Graph and Twitter copy both call SpecProof an `interactive verification prototype`.
- Scope review confirms no lockfile, live adapter, database, infrastructure, or deployment-workflow changes.

## Concerns

- None. The public deployment must still be configured exactly as documented: `SPECPROOF_RUNTIME_MODE=fixture`, `SPECPROOF_ENVIRONMENT=staging`, and no live-only secrets when `VERCEL=1`.

## Review remediation — 2026-07-20

### Status

`DONE`

Task 1 review findings were remediated in implementation commit `efa30bc9e61214def497214be95f20a638916304` (`fix(web): harden fixture runtime boundary`).

### Changed files

- `apps/web/src/server/runtime-config.ts` — is now a pure Vitest-safe parser and treats every non-empty live secret, including whitespace-only values, as configured.
- `apps/web/src/server/runtime-config.server.ts` — owns the frozen application singleton behind `import 'server-only'`.
- `apps/web/src/server/demo-fixture-guard.ts` — consumes the validated server-only singleton.
- `apps/web/src/app/layout.tsx` — evaluates the validated singleton at the root server layout and accepts only credential-free absolute HTTP(S) metadata bases.
- `apps/web/src/server/runtime-config.test.ts` — adds whitespace-only secret coverage.
- `apps/web/src/app/layout.test.ts` — proves root-layout fail-fast behavior and rejects FTP and credential-bearing metadata URLs.
- `apps/web/src/server/route-handlers.test.ts` — asserts exact fixture response contracts, exact SSE replay/headers, preserved validation envelopes, and a throwing live-mode fixture-module sentinel.
- `apps/web/e2e/guided-journey.spec.ts` — asserts the demo label at the mobile viewport.
- `apps/web/vitest.config.ts`, `apps/web/src/test/server-only.ts`, and `apps/web/src/types/server-only.d.ts` — provide a test-only no-op resolution and TypeScript declaration for the Next.js `server-only` boundary without changing dependencies or the lockfile.

Task 2 files, adapters, database schema, infrastructure, deployment workflow, and `pnpm-lock.yaml` were not modified.

### RED/GREEN evidence

#### RED

- Command: `cd apps/web && pnpm exec vitest run src/server/runtime-config.test.ts src/app/layout.test.ts`
- Result: exit 1; 2 test files failed, with 5 failed and 21 passed tests. The exact expected failures showed that FTP and credential-bearing `APP_URL` values still produced `metadataBase`, importing the root layout did not reject missing production runtime variables, and a whitespace-only `DATABASE_URL` was accepted in a Vercel fixture deployment.

#### GREEN

- Command: `cd apps/web && pnpm exec vitest run src/server/runtime-config.test.ts src/app/layout.test.ts`
- Result: exit 0; 2 test files passed and 26 tests passed.
- Command: `cd apps/web && pnpm exec vitest run src/server/route-handlers.test.ts`
- Result: exit 0; 1 test file passed and 10 tests passed. These characterization tests assert exact unchanged fixture JSON, statuses, and cache headers; exact SSE content beginning with `retry: 5000` plus exact `Content-Type`, `Cache-Control`, `Connection`, and replay cursor headers; exact invalid JSON/body/mutation envelopes; and a mock factory that would throw if `demo-fixtures` were evaluated in live mode.
- Verification correction: the first typecheck after route-test expansion exited 2 because heterogeneous object literals inferred optional `undefined` header values that were not assignable to `HeadersInit`. Test cases now construct real `Headers`; the route suite remained 10/10 and the next typecheck exited 0.

### Required verification

- `pnpm --filter @specproof/web test`
  - PASS: exit 0; 8 test files passed and 75 tests passed.
- `pnpm --filter @specproof/web lint`
  - PASS: exit 0; ESLint completed with `--max-warnings=0` and no warnings or errors.
- `pnpm --filter @specproof/web typecheck`
  - PASS: exit 0; `tsc --noEmit` completed without diagnostics.
- `SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging APP_URL=http://localhost:3000 pnpm --filter @specproof/web build`
  - PASS: exit 0; Next.js 16.2.10 compiled successfully, completed TypeScript and page-data collection, and generated 19/19 static pages.
- Negative fail-fast check: `SPECPROOF_RUNTIME_MODE= SPECPROOF_ENVIRONMENT= APP_URL=http://localhost:3000 pnpm --filter @specproof/web build`
  - EXPECTED FAILURE: exit 1 during page-data collection with `Missing required web runtime variables: SPECPROOF_RUNTIME_MODE, SPECPROOF_ENVIRONMENT.` The configured production build was rerun afterward and passed.
- `SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging pnpm test:e2e`
  - PASS: exit 0 after sandbox escalation; 2 Chromium tests passed in 13.6 seconds, including the new mobile label assertion. The first sandboxed attempt exited 1 because the Next.js server could not bind `127.0.0.1:3000` (`listen EPERM`); the command was rerun unchanged outside the sandbox.
- `git diff --check`
  - PASS: exit 0 with no whitespace errors.

### Self-review

- The runtime parser has no server-only side effect and remains directly testable under Vitest; the application singleton exists only in `runtime-config.server.ts` and is imported by both the root server layout and the shared demo guard.
- The root-layout test proves non-demo application evaluation fails fast, while the negative production build proves missing variables stop page-data collection.
- The live route test installs a throwing `demo-fixtures` mock factory and proves the factory is never evaluated for all three demo route groups.
- Successful fixture responses and failure envelopes are exact equality assertions rather than partial matches; SSE replay is an exact string and header contract.
- Metadata rejects non-HTTP(S) protocols and any parsed username or password while preserving valid absolute HTTP(S) URLs.
- The mobile Playwright journey proves the exact accessible demo label is visible at 390 × 844.

### Concerns

- None. Next.js supplies the production `server-only` compiler boundary; Vitest alone maps that specifier to the explicit no-op test module so parser, route, and root-layout tests can execute without weakening the production boundary.
