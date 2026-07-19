# Extractable Superdesign components

## DemoExperience
- Source: `apps/web/src/components/demo-experience.tsx`
- Category: layout
- Description: Selects outside-run dashboards or the persistent in-run application shell, including the completed-run dashboard variant with original/current coverage.
- Extractable props: `view` (DemoView), `operationalState` (OperationalState, default: default).
- Hardcoded: SpecProof wordmark, global navigation labels, sample project identity, icon names, CSS classes.

## GlobalHeader
- Source: `apps/web/src/components/demo-experience.tsx`
- Category: layout
- Description: 56px outside-run navigation for Dashboard, Projects, Reports, help, and account.
- Extractable props: active navigation item if separated in the future.
- Hardcoded: navigation text, logo, help/account/notification icons, CSS classes.

## RunHeader
- Source: `apps/web/src/components/demo-experience.tsx`
- Category: layout
- Description: Persistent project, repository, branch, commit, run version, autosave, and Save & exit header.
- Extractable props: `view`; future source basis and autosave state.
- Hardcoded: sample fixture values and icon names.

## StageRail
- Source: `apps/web/src/components/stage-rail.tsx`
- Category: layout
- Description: Canonical six-stage lifecycle with accessible current, complete, locked, skipped, and needs-attention states.
- Extractable props: `current`, `view`, `cleanRun`.
- Hardcoded: exact six stage labels, stage route map, icon names, CSS classes.

## VerificationBrief
- Source: `apps/web/src/components/verification-brief.tsx`
- Category: layout
- Description: Stable right rail for immutable verification basis, coverage, and safety boundary.
- Extractable props: `view`; future source/contract/run/report basis.
- Hardcoded: fixture repository values, boundary explanation, icons, CSS classes.

## StatusChip
- Source: `apps/web/src/components/status-chip.tsx`
- Category: basic
- Description: Square semantic status label with icon and text; color is never the only signal.
- Extractable props: `status`.
- Hardcoded: exact labels, icons, and semantic CSS variant mapping.

## SystemErrorChip
- Source: `apps/web/src/components/status-chip.tsx`
- Category: basic
- Description: Explicit operational-error label kept separate from requirement outcomes.
- Extractable props: none.
- Hardcoded: warning icon, System error label, semantic class.

## PrimaryAction / ActionBar
- Source: `apps/web/src/components/demo-view-content.tsx`
- Category: basic
- Description: One 48px cobalt next action with quiet secondary actions, an optional prerequisite explanation, and a mobile desktop-handoff notice for safety-sensitive approval.
- Extractable props: `view`, `disabled`, `reason`, `requiresDesktop`, secondary children.
- Hardcoded: route derivation, ArrowRight icon, button CSS classes.

## Metric
- Source: `apps/web/src/components/demo-view-content.tsx`
- Category: basic
- Description: Compact exact-count block used for existing/generated test evidence.
- Extractable props: `label`, `value`, `note`.
- Hardcoded: metric CSS classes.

## OperationalBanner / SystemErrorBanner
- Source: `apps/web/src/components/demo-view-content.tsx`
- Category: basic
- Description: Connecting, reconnecting, polling, waiting, cancellation, and system-error treatments that preserve requirement semantics.
- Extractable props: `state`.
- Hardcoded: recovery copy, state icons, semantic CSS classes.
