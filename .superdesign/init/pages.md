# Key page dependency trees

All dynamic checkpoints share the same complete local dependency tree; the typed `view` selects the rendered checkpoint. Pass every listed file, plus `apps/web/src/app/globals.css` and `.superdesign/design-system.md`, to future Superdesign reproduction tasks.

## / (First-use dashboard)

Entry: `apps/web/src/app/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/lib/demo-journey.ts`
    - `apps/web/src/lib/stage-guard.ts`
  - `apps/web/src/components/demo-view-content.tsx`
    - `apps/web/src/lib/demo-journey.ts`
    - `apps/web/src/components/status-chip.tsx`
  - `apps/web/src/components/stage-rail.tsx`
    - `apps/web/src/lib/demo-journey.ts`
    - `apps/web/src/lib/stage-guard.ts`
  - `apps/web/src/components/verification-brief.tsx`
    - `apps/web/src/lib/demo-journey.ts`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/dashboard-resume (Returning dashboard)

Entry: `apps/web/src/app/demo/[view]/page.tsx`

State variant: `?state=completed` renders the just-finished password-reset run with original 50% and current 100% coverage while preserving dashboard priority ordering.

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/components/demo-view-content.tsx`
  - `apps/web/src/components/stage-rail.tsx`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/components/demo-view-content.tsx`
  - `apps/web/src/components/status-chip.tsx`
  - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/lib/stage-guard.ts`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/project-connect and /demo/project-pinned

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (ProjectConnect, ProjectPinned)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts`
      - `apps/web/src/lib/stage-guard.ts`
  - `apps/web/src/components/stage-rail.tsx`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/intent-describe and /demo/intent-review

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (IntentDescribe, IntentReview)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/components/stage-rail.tsx`
    - `apps/web/src/lib/stage-guard.ts`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/plan and /demo/verify-live

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (PlanView, VerifyLive, OperationalBanner)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/components/stage-rail.tsx`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/results

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (ResultsView, Metric)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts` (fixture and deterministic coverage)
  - `apps/web/src/components/stage-rail.tsx`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/resolve-evidence, /demo/resolve-proposal, /demo/resolve-patch

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (ResolveEvidence, ResolveProposal, ResolvePatch)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/components/stage-rail.tsx`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

Responsive constraint: `resolve-proposal` renders a desktop handoff status at mobile widths and hides the patch-approval action; evidence review and partial-report navigation remain available.

## /demo/resolve-complete

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (ResolveComplete)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/components/stage-rail.tsx`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`

## /demo/report and /demo/publish

Entry: `apps/web/src/app/demo/[view]/page.tsx`

Dependencies:
- `apps/web/src/components/demo-experience.tsx`
  - `apps/web/src/components/demo-view-content.tsx` (ReportView, PublishView)
    - `apps/web/src/components/status-chip.tsx`
    - `apps/web/src/lib/demo-journey.ts`
  - `apps/web/src/components/stage-rail.tsx`
    - `apps/web/src/lib/stage-guard.ts`
  - `apps/web/src/components/verification-brief.tsx`
- `apps/web/src/app/layout.tsx`
  - `apps/web/src/app/globals.css`
