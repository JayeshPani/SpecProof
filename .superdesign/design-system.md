# SpecProof Design System — Reality-First Verification Workspace

## Product context

SpecProof is a verification layer for AI-generated software. It converts a developer's original feature request into a versioned, testable contract; checks the connected repository in an isolated environment; explains unmet requirements with executable evidence; proposes sandbox-only repairs; reverifies the result; and publishes an immutable report or verified pull request.

The primary user is an individual developer. The product must make a complex workflow feel safe and sequential without hiding the evidence that makes the result trustworthy.

The persistent lifecycle has exactly six stages:

1. Project
2. Intent
3. Plan
4. Verify
5. Resolve
6. Report

Repository import, model work, test generation, execution, patching, and reverification are substates within those stages. They are never extra wizard steps.

## Jobs to be done

- Start a new verification without wondering what to do first.
- Pin the exact repository, branch, commit, and contract being verified.
- Review model-inferred requirements before they affect coverage.
- Understand commands, permissions, and blockers before running untrusted code.
- Leave a long-running verification and resume it safely.
- Distinguish a product requirement failure from a runner or infrastructure error.
- See why a requirement passed or failed before deciding to repair it.
- Apply code only in a disposable sandbox, then compare before and after evidence.
- Publish a verified result only when every in-scope requirement passes and no regression is found.

## Design direction

The selected Superdesign reference is `saas-landing-page-for-developer-tool`, adapted from a marketing layout into a calm technical application workspace.

The visual language is “Reality-First”:

1. Evidence before decoration.
2. One active decision per state.
3. Calm structure during long-running work.
4. Strong visible grid and dividers.
5. Honest semantic language for verified, unmet, inconclusive, and system-error states.

Use a strict modernist grid, cream canvas, jet typography, and cobalt only for the active stage, focus, links, and dominant action. Use flat color blocks and 1px rules for hierarchy. Do not use gradients, glass effects, rounded SaaS cards, decorative AI imagery, neon “cyber” styling, bouncy motion, or ornamental shadows.

## Color tokens

### Brand and surfaces

- Canvas: `#E3E2DE`
- Primary surface: `#F4F3EF`
- Raised/overlay surface: `#FFFFFF`
- Jet text: `#141414`
- Secondary text: `#444343`
- Muted label text: `#6A6966`
- Decorative-only muted text: `#7A7A7A`
- Border: `#C7C7C7`
- Strong border: `#8D8C88`
- Cobalt primary: `#1351AA`
- Cobalt hover: `#0F3F86`
- Cobalt soft: `#DCE6F3`
- Cobalt border: `#8DABD1`

### Requirement outcomes

- Verified text/icon: `#176B45`
- Verified background: `#DFEEE5`
- Verified border: `#9DC8AF`
- Unmet text/icon: `#962F2A`
- Unmet background: `#F1DEDB`
- Unmet border: `#D9AAA4`
- Inconclusive/warning text: `#805500`
- Inconclusive/warning background: `#EFE4C7`
- Inconclusive/warning border: `#D8BF82`
- Neutral text: `#4E545B`
- Neutral background: `#E9EAEB`
- Neutral border: `#C4C7CA`

### Code and evidence

- Code surface: `#141414`
- Code text: `#F1F0EC`
- Code muted: `#B8B6B0`
- Code border: `#3B3B3B`
- Diff addition: `#18462F`
- Diff addition soft: `#DDEDE3`
- Diff removal: `#562622`
- Diff removal soft: `#F0DBD8`

Brand and semantic colors are separate. Cobalt never means success. Green is reserved for executed evidence that proves a requirement. Red requirement failures always use an X-circle; system errors use a warning triangle and the explicit label “System error.” Every status uses icon plus text, never color alone.

## Typography

- Interface/display family: `General Sans`, `Aileron`, `Inter`, `ui-sans-serif`, system fallback.
- Code/data family: `IBM Plex Mono`, `SFMono-Regular`, `Consolas`, monospace fallback.

Type scale:

- First-use display: `48px / 50px`, weight 800, tracking `-0.035em`.
- Page outcome/title: `32px / 38px`, weight 700, tracking `-0.025em`.
- Section title: `24px / 30px`, weight 700, tracking `-0.015em`.
- Component title: `18px / 24px`, weight 650.
- Body: `16px / 24px`, weight 400.
- Body strong: `16px / 24px`, weight 650.
- Small: `14px / 20px`, weight 450.
- Label: `12px / 16px`, weight 700, tracking `0.08em`.
- Code/data: `13px / 20px`, weight 450.

Use sentence case except for very short technical identifiers. Reserve uppercase labels for stage eyebrows, compact metadata, and small column headings. Do not use landing-page-scale headings inside the workspace.

## Spacing, shape, and motion

- Four-pixel spacing base: `4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`.
- Controls, panels, chips, cards, and buttons have `0px` corner radius.
- Sections and panels use 1px borders; attention may use one 3px leading edge.
- No component shadows. Modal overlays may use a restrained `0 16px 48px rgb(20 20 20 / 18%)` shadow only to separate the blocking layer.
- Default controls are 44px tall; dominant stage actions are 48px.
- Hover/focus transitions: 150ms linear.
- Disclosure/stage changes: 220ms linear.
- Drawers/overlays: 300ms linear maximum.
- No wizard slide animations, spring easing, counter animation, celebration effects, or continuous pulsing.
- Under `prefers-reduced-motion`, all translation and pulse effects are removed.

## Layout grid

Use a strict 12-column grid with 24px gutters on wide screens and a maximum shell width of 1536px.

### Wide desktop, 1280px and above

- 240px stage rail.
- 24px gap.
- Main task/results area, 640–840px.
- 24px gap.
- 288px Verification Brief rail.
- Outer page padding: 32px.

### Compact desktop, 1024–1279px

- Stage rail reduces to 208px.
- Verification Brief becomes a drawer.
- Main content remains centered and no wider than 840px.

### Tablet, 768–1023px

- Stage rail becomes a compact current-stage header with a stage menu.
- Single task column up to 720px.
- Supporting context follows the primary task.

### Mobile, below 768px

- 16px page margins and panel padding.
- Replace the rail with `Stage N of 6` and a stage-menu button.
- Stack forms, metrics, and expected/actual comparisons.
- Dominant CTA may use a safe-area-aware sticky bottom bar.
- Logs, evidence, and diffs open full-screen.
- Monitoring, requirement review, findings, and reports remain functional.
- Command editing and patch approval present a desktop handoff instead of implying unsafe mobile parity.

Use dividers and whitespace to create groups. Do not wrap every metric or sentence in an individual card.

## Application shells

### Outside a verification

Use a 56px top bar with:

- SpecProof wordmark at left.
- Dashboard, Projects, and Reports navigation.
- Notifications, help, and account at right.

The first-use dashboard shows a short product promise, a three-step lifecycle preview, one dominant `Start verification` action, and a secondary `Try the demonstration repository`. Do not show empty charts.

The returning dashboard prioritizes cards in this order:

1. Waiting for user input.
2. System error or blocker.
3. Running.
4. Draft.
5. Completed report.

Each card has one state-derived CTA.

### Inside a verification

The 56px top bar always shows:

- Project and repository.
- Branch and abbreviated immutable commit.
- Run/report version.
- Autosave state.
- `Save & exit`.

The left stage rail contains exactly Project, Intent, Plan, Verify, Resolve, Report.

Stage states:

- Current: cobalt marker and 3px cobalt left rule, jet label, `aria-current="step"`.
- Complete/viewable: jet check icon and interactive neutral label.
- Needs attention: amber diamond plus count.
- Skipped: neutral dash and explicit `Skipped` label.
- Locked: muted lock and readable prerequisite.
- Superseded: history icon in the version menu, not normal progression.

The main column begins with a stage eyebrow, outcome-oriented title, one sentence explaining why the decision matters, the current task, optional supporting detail, and an action bar. Titles describe outcomes such as “Confirm what this feature must prove,” not internal nouns alone.

The Verification Brief rail contains only stable context:

- Repository, branch, commit, and import timestamp.
- Contract version and in-scope requirement count.
- Run and report versions.
- Current coverage or pre-run state.
- Sandbox and repository-write boundary.
- `View version history`.

It never duplicates the primary action.

## Action hierarchy

Every state has exactly one visually dominant cobalt action. Use outcome-specific labels such as:

- `Import repository`
- `Generate requirements`
- `Confirm 4 requirements`
- `Run verification in sandbox`
- `Review 2 unmet requirements`
- `Generate sandbox fix`
- `Apply in sandbox`
- `View verified report`
- `Create verified pull request`

Secondary actions remain available but visually quiet: Save & exit, cancel, retry, inspect, download, copy, or proceed to a partial report. Destructive, version-forking, and publishing actions require an explicit confirmation.

## Core components

### Buttons

- Primary: cobalt fill, cream/white text, 48px for the dominant action.
- Secondary: surface fill, jet text, 1px strong border.
- Tertiary: text-only with a bordered focus/hover surface.
- Danger: danger text/border; solid red only inside destructive confirmation.
- Focus: 3px cobalt outline with 2px canvas offset.
- Disabled actions include a nearby explanation when the prerequisite is not obvious.

### Forms

- Labels remain visible above controls.
- Inputs are at least 44px tall.
- Textareas begin at 160px and resize vertically.
- Source-specific controls are progressively disclosed only after GitHub, ZIP, or demo is selected.
- Helper/error text appears below without replacing labels.
- Validate on blur and submission, not on every keystroke.

### Requirement row/card

Contains requirement number, title, semantic outcome/status, statement, concise evidence or verification method, evidence count/files, and context-specific actions. Unresolved or unmet items sort first when the stage requires a decision. Passed results collapse to compact rows; failed results retain one-sentence evidence.

### Status chip

24px high, square corners, 14px icon, 12px semibold label, semantic soft fill and border. Never use a colored dot without text.

### Phase timeline

Use for import, verification, patch generation, and reverification. Each phase shows name, state icon, plain-language activity, elapsed time when useful, and an optional technical disclosure. Agent names and raw events are under `View activity` rather than primary UI.

### Result summary

Hierarchy:

1. `2 of 4 requirements verified`.
2. `50% intent coverage`.
3. Existing/generated/regression test summary.
4. One dominant next action.
5. Requirement result list.

Percentage never appears without the exact verified/total count.

### Evidence panel

Tabs: Why this result, Reproduction, Generated test, Relevant code, Logs. Open on Why this result. Use the jet code surface for code and logs. Include file/line metadata, copy, wrapping, and accessible scroll labels.

Visually distinguish:

- Deterministic runtime evidence.
- Model-generated inference or explanation.
- User-edited requirement language.

### Diff viewer

Side-by-side at 1180px and above; unified below. Use `+` and `−` markers in addition to color. Provide a sticky file header and collapse controls. Mobile may inspect the diff full-screen but cannot approve a patch.

### Version impact notice

Before editing Project, Intent, or Plan after completion, show what downstream artifacts will be replaced, what historical evidence is preserved, current/proposed version identifiers, `Create new version`, and `Keep current version`. Old evidence is never called stale when it remains valid for its original inputs.

### Blocker panel

Persistent within the affected stage. Includes plain-language cause, what work was preserved, one recommended action, alternatives, and a support/correlation ID. Human approval, unsupported repository, revoked GitHub access, quota exhaustion, and infrastructure outage use distinct copy.

## Requirement outcomes and operational states

Requirement outcomes:

- Verified: green check-circle. Executed evidence proves the condition.
- Unmet: red X-circle. Executed evidence contradicts the condition.
- Inconclusive: amber question-diamond. Evidence cannot establish an outcome.
- Not run: neutral minus-circle. Verification did not execute.
- Out of scope: neutral slash-circle plus rationale.

Operational/job states:

- Draft: neutral document.
- Queued: neutral clock.
- Running: cobalt activity icon.
- Waiting for input: amber hand/attention icon.
- Blocked: amber barrier and explicit prerequisite.
- Connecting/live: cobalt-neutral connection state.
- Reconnecting: retained current phase plus `Reconnecting…` and last-update time.
- Replaying missed events: explicit replay state; never duplicate actions.
- Offline: preserved server state and polling/retry message.
- Completed: neutral completion label; requirement outcomes determine success.
- System error: red warning triangle and explicit wording that no product conclusion was reached.
- Cancelled: neutral stop icon.
- Superseded: neutral history icon.

Stream loss never turns the backend run into a failure. Live screens explain that the user can leave and verification will continue.

## Canonical guided behavior

- Project advances only after a source is imported and pinned to an immutable SHA/digest.
- Intent advances only after every inferred/ambiguous requirement is accepted, edited, made optional, or removed.
- Plan advances only after blockers are resolved and sandbox permissions/commands are approved.
- Verify is a resumable background-job workspace, not an agent-chat screen.
- Resolve is marked `Skipped` on clean runs and `Needs attention` on imperfect runs.
- A user may continue to a partial report without applying a fix.
- Report is available for every terminal run; only fully covered, regression-free runs are labeled verified.
- Completed stages are viewable. Entering edit mode creates a new version only after impact confirmation.
- Locked deep links redirect to the current actionable stage and explain the prerequisite.
- Retry preserves safe completed evidence. Changing source or contract creates a new run.

## Content rules

- Lead with observable outcomes: “Two requirements are unmet.”
- Use “Requirements to verify” as primary UI language and “Intent Contract” as supporting product terminology.
- Distinguish “Verification completed” from “Feature verified.”
- Say “System error” when execution infrastructure fails.
- State what was preserved and the safest recovery action.
- Explain repository-write boundaries before patch and publish actions.
- Use exact counts, commit identifiers, and version references.
- Never claim secure, complete, or verified unless deterministic evidence supports it.

## Accessibility

Target WCAG 2.2 AA.

- All targets are at least 44×44px.
- Everything is keyboard reachable with visible focus.
- Use semantic header/nav/main/aside/action landmarks.
- Stage navigation is an ordered list with `aria-current="step"`.
- Move focus to the new stage heading after navigation.
- Background completion never steals focus.
- Announce summarized phase changes through a polite live region; never stream every log line to assistive technology.
- Blocking system errors may announce assertively once.
- Labels, descriptions, errors, and required state are programmatically connected.
- Evidence tabs follow standard keyboard behavior.
- Code regions have accessible names and keyboard scrolling.
- Support 200% text zoom without hidden actions or overlapping sticky bars.
- Respect `prefers-reduced-motion` and `prefers-contrast`.

Every screen must answer: what is being verified, which version it applies to, where the user is, what happened, what needs attention, and what the safest next action is.
