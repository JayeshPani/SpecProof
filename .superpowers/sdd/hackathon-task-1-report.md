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
