# Theme and design system

## Production global CSS

- File: `apps/web/src/app/globals.css`
- This is the source of truth for the implemented light-first application theme and responsive behavior.

```css
:root {
  color-scheme: light;
  --sp-canvas: #e3e2de;
  --sp-surface: #f4f3ef;
  --sp-surface-raised: #ffffff;
  --sp-ink: #141414;
  --sp-ink-secondary: #444343;
  --sp-ink-muted: #6a6966;
  --sp-ink-decorative: #7a7a7a;
  --sp-border: #c7c7c7;
  --sp-border-strong: #8d8c88;
  --sp-cobalt: #1351aa;
  --sp-cobalt-hover: #0f3f86;
  --sp-cobalt-soft: #dce6f3;
  --sp-cobalt-border: #8dabd1;
  --sp-verified: #176b45;
  --sp-verified-bg: #dfeee5;
  --sp-verified-border: #9dc8af;
  --sp-unmet: #962f2a;
  --sp-unmet-bg: #f1dedb;
  --sp-unmet-border: #d9aaa4;
  --sp-warning: #805500;
  --sp-warning-bg: #efe4c7;
  --sp-warning-border: #d8bf82;
  --sp-neutral: #4e545b;
  --sp-neutral-bg: #e9eaeb;
  --sp-neutral-border: #c4c7ca;
  --sp-code: #141414;
  --sp-code-text: #f1f0ec;
  --sp-code-muted: #b8b6b0;
  --sp-code-border: #3b3b3b;
  --sp-diff-add: #18462f;
  --sp-diff-add-soft: #ddede3;
  --sp-diff-remove: #562622;
  --sp-diff-remove-soft: #f0dbd8;
  --sp-font-ui:
    'General Sans', 'Aileron', 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
    'Segoe UI', sans-serif;
  --sp-font-mono: 'IBM Plex Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  --sp-space-1: 4px;
  --sp-space-2: 8px;
  --sp-space-3: 12px;
  --sp-space-4: 16px;
  --sp-space-5: 20px;
  --sp-space-6: 24px;
  --sp-space-8: 32px;
  --sp-space-10: 40px;
  --sp-space-12: 48px;
  --sp-space-16: 64px;
  --sp-space-20: 80px;
  --sp-radius: 0px;
  --sp-topbar-height: 56px;
  --sp-stage-rail-width: 240px;
  --sp-brief-rail-width: 288px;
  --sp-content-max: 840px;
  --sp-shell-max: 1536px;
  --sp-duration-fast: 150ms;
  --sp-ease: linear;
  --sp-focus: 0 0 0 3px #1351aa, 0 0 0 5px #e3e2de;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  background: var(--sp-canvas);
  color: var(--sp-ink);
  font-family: var(--sp-font-ui);
  scroll-behavior: smooth;
}

body {
  margin: 0;
  min-width: 320px;
  background: var(--sp-canvas);
  color: var(--sp-ink);
  font-family: var(--sp-font-ui);
  line-height: 1.5;
  text-rendering: optimizeLegibility;
}

button,
input,
select,
textarea {
  border-radius: 0;
  color: inherit;
  font: inherit;
}

button,
a,
input,
select,
textarea,
[tabindex] {
  transition-duration: var(--sp-duration-fast);
  transition-property: color, background-color, border-color, opacity;
  transition-timing-function: var(--sp-ease);
}

a {
  color: inherit;
  text-decoration: none;
}

button,
summary,
select {
  cursor: pointer;
}

:focus-visible {
  outline: none;
  box-shadow: var(--sp-focus);
}

code,
pre,
kbd,
samp,
.mono {
  font-family: var(--sp-font-mono);
}

::selection {
  background: var(--sp-cobalt);
  color: #ffffff;
}

h1,
h2,
h3,
p {
  margin-top: 0;
}

h1,
h2,
h3 {
  letter-spacing: -0.02em;
  line-height: 1.2;
}

h2 {
  font-size: 20px;
}

h3 {
  font-size: 16px;
}

.skip-link {
  position: fixed;
  z-index: 1000;
  top: 8px;
  left: 8px;
  padding: 10px 14px;
  transform: translateY(-150%);
  background: var(--sp-ink);
  color: #ffffff;
}

.skip-link:focus {
  transform: translateY(0);
}

.eyebrow {
  margin-bottom: 8px;
  color: var(--sp-ink-muted);
  font-size: 12px;
  font-weight: 750;
  letter-spacing: 0.08em;
  line-height: 16px;
  text-transform: uppercase;
}

.button {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid transparent;
  padding: 10px 16px;
  background: transparent;
  font-size: 14px;
  font-weight: 700;
  line-height: 20px;
  white-space: nowrap;
}

.button-primary {
  min-height: 48px;
  border-color: var(--sp-cobalt);
  background: var(--sp-cobalt);
  color: #ffffff;
}

.button-primary:hover {
  border-color: var(--sp-cobalt-hover);
  background: var(--sp-cobalt-hover);
}

.button-secondary {
  border-color: var(--sp-border-strong);
  background: var(--sp-surface);
  color: var(--sp-ink);
}

.button-secondary:hover,
.button-tertiary:hover {
  border-color: var(--sp-ink);
  background: var(--sp-surface-raised);
}

.button-tertiary {
  border-color: transparent;
  color: var(--sp-ink-secondary);
}

.button-danger {
  border-color: var(--sp-unmet-border);
  color: var(--sp-unmet);
}

.button.is-disabled,
.button[aria-disabled='true'] {
  cursor: not-allowed;
  border-color: var(--sp-neutral-border);
  background: var(--sp-neutral-bg);
  color: var(--sp-ink-muted);
}

.text-button {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 7px;
  border: 0;
  padding: 8px 0;
  background: transparent;
  color: var(--sp-cobalt);
  font-size: 13px;
  font-weight: 700;
}

.wordmark {
  display: inline-flex;
  height: 100%;
  align-items: center;
  gap: 10px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.wordmark > span {
  display: grid;
  width: 31px;
  height: 31px;
  place-items: center;
  border: 1px solid var(--sp-ink);
  background: var(--sp-ink);
  color: #ffffff;
  font-family: var(--sp-font-mono);
  font-size: 11px;
  letter-spacing: -0.04em;
}

.global-header,
.run-header {
  position: sticky;
  z-index: 40;
  top: 0;
  display: flex;
  height: var(--sp-topbar-height);
  align-items: center;
  border-bottom: 1px solid var(--sp-ink);
  background: var(--sp-surface);
}

.global-header {
  padding: 0 32px;
}

.global-header > nav {
  display: flex;
  height: 100%;
  align-items: center;
  gap: 28px;
  margin-left: 56px;
  font-size: 14px;
  font-weight: 650;
}

.global-header > nav a,
.save-exit {
  display: inline-flex;
  height: 44px;
  align-items: center;
  border-bottom: 2px solid transparent;
}

.global-header > nav a:hover,
.save-exit:hover {
  border-bottom-color: var(--sp-cobalt);
  color: var(--sp-cobalt);
}

.global-actions {
  display: flex;
  gap: 4px;
  margin-left: auto;
}

.global-actions button {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 0;
  background: transparent;
}

.first-use-main,
.returning-main {
  width: min(100% - 64px, 1280px);
  margin: 0 auto;
  padding: 72px 0 80px;
}

.first-use-hero {
  display: grid;
  max-width: 900px;
  grid-template-columns: minmax(0, 1fr);
  padding: 24px 0 64px;
}

.first-use-hero h1 {
  max-width: 780px;
  margin-bottom: 24px;
  font-size: clamp(40px, 5vw, 64px);
  font-weight: 800;
  letter-spacing: -0.045em;
  line-height: 0.98;
}

.first-use-hero > p:not(.eyebrow) {
  max-width: 720px;
  margin-bottom: 32px;
  color: var(--sp-ink-secondary);
  font-size: 19px;
  line-height: 29px;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.lifecycle-preview {
  border-top: 1px solid var(--sp-ink);
  border-bottom: 1px solid var(--sp-ink);
  background: var(--sp-surface);
}

.lifecycle-preview .section-heading {
  padding: 24px 28px;
  border-bottom: 1px solid var(--sp-border);
}

.lifecycle-preview ol {
  display: grid;
  margin: 0;
  padding: 0;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
}

.lifecycle-preview li {
  display: grid;
  min-height: 190px;
  grid-template-columns: auto 1fr;
  gap: 16px;
  align-content: start;
  padding: 28px;
  border-right: 1px solid var(--sp-border);
}

.lifecycle-preview li:last-child {
  border-right: 0;
}

.lifecycle-preview li > span {
  grid-column: 1 / -1;
  color: var(--sp-cobalt);
  font-family: var(--sp-font-mono);
  font-size: 12px;
  font-weight: 700;
}

.lifecycle-preview li svg {
  color: var(--sp-cobalt);
}

.lifecycle-preview strong {
  display: block;
  margin-bottom: 6px;
  font-size: 17px;
}

.lifecycle-preview p,
.cloud-boundary p {
  margin: 0;
  color: var(--sp-ink-secondary);
  font-size: 14px;
}

.cloud-boundary {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  padding: 18px 20px;
  border-left: 3px solid var(--sp-cobalt);
  background: var(--sp-cobalt-soft);
}

.cloud-boundary svg {
  flex: 0 0 auto;
  color: var(--sp-cobalt);
}

.dashboard-title-row {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 32px;
  margin-bottom: 40px;
}

.dashboard-title-row h1 {
  margin-bottom: 8px;
  font-size: 40px;
}

.dashboard-title-row p:last-child {
  margin-bottom: 0;
  color: var(--sp-ink-secondary);
}

.run-list {
  display: grid;
  border-top: 1px solid var(--sp-ink);
}

.run-card {
  display: grid;
  min-height: 160px;
  grid-template-columns: 148px minmax(0, 1fr) auto;
  gap: 28px;
  align-items: center;
  padding: 24px;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
  border-left: 3px solid var(--sp-neutral-border);
  background: var(--sp-surface);
}

.run-card.tone-attention {
  border-left-color: var(--sp-unmet);
  background: var(--sp-unmet-bg);
}

.run-card.tone-error {
  border-left-color: var(--sp-warning);
}

.run-card.tone-running {
  border-left-color: var(--sp-cobalt);
}

.run-card.tone-verified {
  border-left-color: var(--sp-verified);
}

.run-card-state {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 750;
}

.tone-attention .run-card-state,
.tone-attention .run-card-state svg {
  color: var(--sp-unmet);
}

.tone-error .run-card-state,
.tone-error .run-card-state svg {
  color: var(--sp-warning);
}

.tone-running .run-card-state,
.tone-running .run-card-state svg {
  color: var(--sp-cobalt);
}

.tone-verified .run-card-state,
.tone-verified .run-card-state svg {
  color: var(--sp-verified);
}

.run-card h2 {
  margin-bottom: 3px;
  font-size: 19px;
}

.run-meta {
  color: var(--sp-ink-muted);
  font-family: var(--sp-font-mono);
  font-size: 12px;
}

.run-card-copy > p:last-child {
  margin-bottom: 0;
  color: var(--sp-ink-secondary);
  font-size: 14px;
}

.dashboard-analytics {
  display: grid;
  margin-top: 48px;
  border: 1px solid var(--sp-border);
  background: var(--sp-surface);
  grid-template-columns: repeat(3, 1fr);
}

.dashboard-analytics > div {
  display: flex;
  min-height: 112px;
  flex-direction: column;
  justify-content: center;
  padding: 24px;
  border-right: 1px solid var(--sp-border);
}

.dashboard-analytics > div:last-child {
  border-right: 0;
}

.dashboard-analytics span {
  color: var(--sp-ink-muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.dashboard-analytics strong {
  font-size: 28px;
}

.run-header {
  padding: 0 24px;
}

.run-basis {
  display: flex;
  min-width: 0;
  height: 100%;
  align-items: center;
  gap: 0;
  margin-left: 24px;
  border-left: 1px solid var(--sp-border);
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.run-basis > * {
  display: inline-flex;
  height: 100%;
  align-items: center;
  gap: 5px;
  padding: 0 12px;
  border-right: 1px solid var(--sp-border);
  white-space: nowrap;
}

.run-basis .project-name {
  color: var(--sp-ink);
  font-weight: 750;
}

.run-basis .repo-name {
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.run-actions {
  display: flex;
  height: 100%;
  align-items: center;
  gap: 18px;
  margin-left: auto;
  font-size: 13px;
}

.autosave,
.save-exit {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.autosave {
  color: var(--sp-neutral);
}

.mobile-run-title {
  display: none;
}

.run-grid {
  display: grid;
  width: min(100%, var(--sp-shell-max));
  min-height: calc(100vh - var(--sp-topbar-height));
  grid-template-columns: var(--sp-stage-rail-width) minmax(580px, var(--sp-content-max)) var(
      --sp-brief-rail-width
    );
  gap: 24px;
  margin: 0 auto;
  padding: 0 32px;
}

.stage-rail,
.verification-brief {
  position: sticky;
  top: var(--sp-topbar-height);
  align-self: start;
  max-height: calc(100vh - var(--sp-topbar-height));
  overflow-y: auto;
}

.stage-rail {
  margin-left: -32px;
  border-right: 1px solid var(--sp-border-strong);
  background: var(--sp-surface);
}

.stage-rail-heading {
  height: 56px;
  padding: 20px 24px 0 32px;
  border-bottom: 1px solid var(--sp-border);
  color: var(--sp-ink-muted);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.stage-rail ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

.stage-item {
  min-height: 76px;
  border-bottom: 1px solid var(--sp-border);
  border-left: 3px solid transparent;
}

.stage-link {
  display: flex;
  min-height: 76px;
  align-items: flex-start;
  gap: 12px;
  padding: 17px 20px 14px 29px;
}

.stage-link > svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.stage-link > span {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.stage-link strong {
  font-size: 14px;
}

.stage-link small {
  margin-top: 2px;
  color: var(--sp-ink-muted);
  font-size: 11px;
  line-height: 15px;
}

.stage-item.is-current {
  border-left-color: var(--sp-cobalt);
  background: var(--sp-cobalt-soft);
}

.stage-item.is-current .stage-link > svg {
  color: var(--sp-cobalt);
  fill: var(--sp-cobalt);
}

.stage-item.is-complete .stage-link > svg {
  color: var(--sp-ink);
}

.stage-item.is-locked {
  color: var(--sp-ink-muted);
}

.stage-item.needs-attention {
  border-left-color: var(--sp-warning);
  background: var(--sp-warning-bg);
}

.stage-item.needs-attention svg {
  color: var(--sp-warning);
  fill: var(--sp-warning);
}

.stage-item a:hover {
  background: var(--sp-surface-raised);
}

.run-main {
  min-width: 0;
  padding: 56px 0 96px;
}

.stage-intro {
  margin-bottom: 36px;
  padding-bottom: 32px;
  border-bottom: 1px solid var(--sp-ink);
}

.stage-intro h1 {
  max-width: 720px;
  margin-bottom: 14px;
  font-size: clamp(30px, 3vw, 38px);
  font-weight: 750;
  letter-spacing: -0.035em;
}

.stage-intro .lede {
  max-width: 720px;
  margin-bottom: 0;
  color: var(--sp-ink-secondary);
  font-size: 16px;
  line-height: 25px;
}

.verification-brief {
  margin-right: -32px;
  border-right: 1px solid var(--sp-border-strong);
  border-bottom: 1px solid var(--sp-border-strong);
  border-left: 1px solid var(--sp-border-strong);
  background: var(--sp-surface);
}

.brief-heading {
  padding: 20px;
  border-bottom: 1px solid var(--sp-ink);
}

.brief-heading h2 {
  margin: 0;
  font-size: 17px;
}

.brief-list {
  margin: 0;
}

.brief-list > div {
  display: grid;
  gap: 4px;
  padding: 13px 20px;
  border-bottom: 1px solid var(--sp-border);
}

.brief-list dt {
  color: var(--sp-ink-muted);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.brief-list dd {
  margin: 0;
  overflow-wrap: anywhere;
  font-size: 13px;
  font-weight: 650;
}

.boundary-note {
  display: flex;
  gap: 10px;
  padding: 18px 20px;
  border-bottom: 1px solid var(--sp-border);
  background: var(--sp-cobalt-soft);
}

.boundary-note svg {
  flex: 0 0 auto;
  color: var(--sp-cobalt);
}

.boundary-note p {
  margin: 0;
  color: var(--sp-ink-secondary);
  font-size: 12px;
  line-height: 18px;
}

.verification-brief > .text-button {
  margin: 6px 20px;
}

.brief-basis {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid var(--sp-border);
  color: var(--sp-ink-muted);
  font-size: 11px;
}

.task-section {
  margin: 0 0 24px;
  border: 1px solid var(--sp-border-strong);
  background: var(--sp-surface);
}

.section-heading {
  display: flex;
  min-height: 72px;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 18px 20px;
  border-bottom: 1px solid var(--sp-border);
}

.section-heading .eyebrow {
  margin-bottom: 4px;
}

.section-heading h2 {
  margin: 0;
  font-size: 19px;
}

.step-state,
.attention-count,
.autosave-inline {
  display: inline-flex;
  min-height: 26px;
  align-items: center;
  border: 1px solid var(--sp-neutral-border);
  padding: 3px 8px;
  background: var(--sp-neutral-bg);
  color: var(--sp-neutral);
  font-size: 11px;
  font-weight: 750;
  white-space: nowrap;
}

.attention-count {
  border-color: var(--sp-warning-border);
  background: var(--sp-warning-bg);
  color: var(--sp-warning);
}

.action-zone {
  margin-top: 32px;
  padding-top: 20px;
  border-top: 1px solid var(--sp-ink);
}

.action-reason {
  margin-bottom: 10px;
  color: var(--sp-warning);
  font-size: 13px;
  font-weight: 650;
}

.mobile-handoff {
  display: none;
}

.action-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.secondary-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}

.source-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.source-option {
  display: flex;
  min-height: 170px;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  border: 0;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
  padding: 20px;
  background: var(--sp-surface);
  text-align: left;
}

.source-option:last-child {
  border-right: 0;
}

.source-option.is-selected {
  box-shadow: inset 0 -3px 0 var(--sp-cobalt);
  background: var(--sp-cobalt-soft);
}

.source-option svg {
  color: var(--sp-cobalt);
}

.source-option span {
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.form-stack {
  display: grid;
  gap: 18px;
  padding: 24px;
}

.form-stack label,
.field-label {
  display: grid;
  gap: 7px;
  font-size: 13px;
  font-weight: 750;
}

select,
input[type='text'] {
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--sp-border-strong);
  padding: 9px 12px;
  background: var(--sp-surface-raised);
}

.connected-row {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 10px;
  border-left: 3px solid var(--sp-cobalt);
  padding: 8px 14px;
  background: var(--sp-cobalt-soft);
  font-size: 13px;
}

.connected-row .text-button {
  margin-left: auto;
}

.helper-text {
  margin: -4px 0 0;
  color: var(--sp-ink-muted);
  font-size: 12px;
}

.upload-zone {
  display: grid;
  justify-items: start;
  gap: 8px;
  margin: 24px;
  border: 1px dashed var(--sp-border-strong);
  padding: 28px;
}

.upload-zone span {
  color: var(--sp-ink-secondary);
  font-size: 13px;
}

.upload-zone input {
  margin-top: 8px;
}

.outcome-strip,
.report-seal {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 24px;
  border: 1px solid var(--sp-cobalt-border);
  border-left: 3px solid var(--sp-cobalt);
  padding: 18px 20px;
  background: var(--sp-cobalt-soft);
}

.outcome-strip > div,
.report-seal > div {
  display: flex;
  flex-direction: column;
}

.outcome-strip span,
.report-seal span {
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.phase-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.phase-list li {
  display: grid;
  min-height: 76px;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 12px 20px;
  border-bottom: 1px solid var(--sp-border);
}

.phase-list.compact li {
  min-height: 52px;
}

.phase-list li > span {
  display: flex;
  flex-direction: column;
}

.phase-list li small {
  color: var(--sp-ink-muted);
}

.phase-list li > time,
.phase-list li > small {
  font-family: var(--sp-font-mono);
  font-size: 11px;
}

.phase-complete svg {
  color: var(--sp-neutral);
}

.phase-current {
  border-left: 3px solid var(--sp-cobalt);
  background: var(--sp-cobalt-soft);
}

.phase-current svg {
  color: var(--sp-cobalt);
  fill: var(--sp-cobalt);
}

.phase-queued {
  color: var(--sp-ink-muted);
}

.facts-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-bottom: 1px solid var(--sp-border);
}

.facts-grid > div {
  display: flex;
  min-height: 88px;
  flex-direction: column;
  justify-content: center;
  padding: 16px;
  border-right: 1px solid var(--sp-border);
}

.facts-grid > div:last-child {
  border-right: 0;
}

.facts-grid span {
  color: var(--sp-ink-muted);
  font-size: 11px;
  text-transform: uppercase;
}

.facts-grid strong {
  font-size: 14px;
}

.disclosure,
.alternate-state {
  border-top: 1px solid var(--sp-border);
}

.disclosure summary,
.alternate-state summary {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  font-size: 13px;
  font-weight: 700;
  list-style: none;
}

.disclosure summary::-webkit-details-marker,
.alternate-state summary::-webkit-details-marker {
  display: none;
}

.disclosure pre,
.tab-panel pre {
  margin: 0;
  border-top: 1px solid var(--sp-code-border);
}

pre {
  max-width: 100%;
  overflow-x: auto;
  padding: 18px 20px;
  background: var(--sp-code);
  color: var(--sp-code-text);
  font-size: 12px;
  line-height: 20px;
  white-space: pre-wrap;
}

.disclosure-body {
  margin: 0;
  padding: 4px 20px 18px;
  color: var(--sp-ink-secondary);
  font-size: 13px;
}

.alternate-state {
  margin-top: 24px;
  border: 1px solid var(--sp-border);
  background: var(--sp-surface);
}

.alternate-state .banner {
  margin: 0;
  border-right: 0;
  border-bottom: 0;
  border-left-width: 0;
}

.intent-textarea {
  width: calc(100% - 40px);
  min-height: 190px;
  margin: 0 20px;
  resize: vertical;
  border: 1px solid var(--sp-border-strong);
  padding: 14px;
  background: var(--sp-surface-raised);
  font-size: 15px;
  line-height: 24px;
}

.task-section > .field-label {
  margin: 20px 20px 8px;
}

.task-section > .helper-text {
  margin: 8px 20px 20px;
}

.context-list {
  display: grid;
  border-top: 1px solid var(--sp-border);
}

.context-row {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 9px;
  border: 0;
  border-bottom: 1px solid var(--sp-border);
  padding: 10px 20px;
  background: var(--sp-surface-raised);
  text-align: left;
}

.context-row span {
  margin-left: auto;
  color: var(--sp-cobalt);
  font-size: 12px;
  font-weight: 700;
}

.requirement-card {
  margin: 20px;
  border: 1px solid var(--sp-warning-border);
  border-left: 3px solid var(--sp-warning);
  padding: 20px;
  background: var(--sp-warning-bg);
}

.requirement-card h3 {
  margin-bottom: 8px;
  font-size: 18px;
}

.requirement-card > p {
  color: var(--sp-ink-secondary);
}

.requirement-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.requirement-id {
  color: var(--sp-ink-muted);
  font-family: var(--sp-font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.provenance-label {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  border-left: 2px solid var(--sp-warning);
  padding-left: 10px;
  color: var(--sp-warning) !important;
  font-size: 12px;
  font-weight: 650;
}

.provenance-label.model {
  border-left-color: var(--sp-cobalt);
  color: var(--sp-cobalt) !important;
}

.decision-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 18px;
}

.requirement-stack {
  display: grid;
}

.requirement-row {
  display: grid;
  min-height: 132px;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 22px;
  align-items: center;
  padding: 20px;
  border-top: 1px solid var(--sp-border);
  background: var(--sp-surface);
}

.requirement-row h3 {
  margin: 3px 0 7px;
}

.requirement-row p {
  margin: 0;
  color: var(--sp-ink-secondary);
  font-size: 13px;
}

.requirement-method {
  display: flex;
  max-width: 190px;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
}

.requirement-method span {
  color: var(--sp-cobalt);
  font-size: 12px;
  font-weight: 750;
}

.requirement-method small {
  color: var(--sp-ink-muted);
  font-size: 11px;
}

.status-chip {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  gap: 5px;
  border: 1px solid;
  padding: 2px 7px;
  font-size: 11px;
  font-weight: 750;
  white-space: nowrap;
}

.status-verified {
  border-color: var(--sp-verified-border);
  background: var(--sp-verified-bg);
  color: var(--sp-verified);
}

.status-unmet,
.status-system-error {
  border-color: var(--sp-unmet-border);
  background: var(--sp-unmet-bg);
  color: var(--sp-unmet);
}

.status-inconclusive {
  border-color: var(--sp-warning-border);
  background: var(--sp-warning-bg);
  color: var(--sp-warning);
}

.status-not_run,
.status-out_of_scope {
  border-color: var(--sp-neutral-border);
  background: var(--sp-neutral-bg);
  color: var(--sp-neutral);
}

.summary-line {
  display: grid;
  margin-bottom: 20px;
  border: 1px solid var(--sp-border-strong);
  background: var(--sp-surface);
  grid-template-columns: repeat(4, 1fr);
}

.summary-line > span {
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-right: 1px solid var(--sp-border);
  font-size: 12px;
}

.summary-line > span:last-child {
  border-right: 0;
}

.summary-line strong {
  font-size: 20px;
}

.banner {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
  border: 1px solid;
  border-left-width: 3px;
  padding: 16px 18px;
}

.banner > svg {
  flex: 0 0 auto;
  margin-top: 2px;
}

.banner p:last-child,
.banner div > p:last-child {
  margin-bottom: 0;
}

.banner h2 {
  margin: 10px 0 6px;
  font-size: 17px;
}

.banner p {
  color: var(--sp-ink-secondary);
  font-size: 13px;
}

.banner-info {
  border-color: var(--sp-cobalt-border);
  background: var(--sp-cobalt-soft);
  color: var(--sp-cobalt);
}

.banner-warning {
  border-color: var(--sp-warning-border);
  background: var(--sp-warning-bg);
  color: var(--sp-warning);
}

.banner-error {
  border-color: var(--sp-unmet-border);
  background: var(--sp-unmet-bg);
  color: var(--sp-unmet);
}

.banner-neutral {
  border-color: var(--sp-neutral-border);
  background: var(--sp-neutral-bg);
  color: var(--sp-neutral);
}

.no-blockers {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 20px;
  border: 1px solid var(--sp-neutral-border);
  padding: 14px 18px;
  background: var(--sp-neutral-bg);
  color: var(--sp-neutral);
  font-size: 13px;
}

.plan-list {
  display: grid;
}

.plan-row {
  border-bottom: 1px solid var(--sp-border);
}

.plan-row:last-child {
  border-bottom: 0;
}

.plan-row summary {
  display: flex;
  min-height: 64px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 20px;
  list-style: none;
}

.plan-row summary > span {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.plan-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-top: 1px solid var(--sp-border);
  background: var(--sp-surface-raised);
}

.plan-detail-grid > div {
  min-height: 90px;
  padding: 14px 18px;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
}

.plan-detail-grid > div:nth-child(even) {
  border-right: 0;
}

.plan-detail-grid > div.full {
  grid-column: 1 / -1;
  border-right: 0;
}

.plan-detail-grid span {
  display: block;
  margin-bottom: 5px;
  color: var(--sp-ink-muted);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.plan-detail-grid code,
.plan-detail-grid p {
  margin: 0;
  overflow-wrap: anywhere;
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.permission-block,
.approval-boundary,
.permissions-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  border: 1px solid var(--sp-cobalt-border);
  border-left: 3px solid var(--sp-cobalt);
  padding: 18px 20px;
  background: var(--sp-cobalt-soft);
}

.permission-block > div,
.approval-boundary,
.permissions-box {
  align-items: flex-start;
}

.permission-block > div {
  display: flex;
  gap: 12px;
}

.permission-block h2,
.approval-boundary strong,
.permissions-box strong {
  margin: 0 0 3px;
  font-size: 15px;
}

.permission-block p,
.approval-boundary p,
.permissions-box p {
  margin: 0;
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.permission-block code {
  padding: 7px 9px;
  border: 1px solid var(--sp-code-border);
  background: var(--sp-code);
  color: var(--sp-code-text);
  font-size: 11px;
}

.live-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 20px;
  border: 1px solid var(--sp-cobalt-border);
  padding: 14px 18px;
  background: var(--sp-cobalt-soft);
}

.live-summary > div {
  display: flex;
  align-items: center;
  gap: 14px;
}

.live-summary p {
  margin: 0;
  color: var(--sp-ink-secondary);
  font-size: 13px;
}

.connection-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--sp-cobalt);
  font-size: 12px;
  font-weight: 750;
}

.live-summary small {
  color: var(--sp-ink-muted);
  font-family: var(--sp-font-mono);
}

.result-hero {
  display: grid;
  min-height: 210px;
  margin-bottom: 20px;
  border: 1px solid var(--sp-unmet-border);
  border-top: 3px solid var(--sp-unmet);
  background: var(--sp-surface);
  grid-template-columns: 1fr 1.4fr;
}

.result-hero > div:first-child {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 28px;
  border-right: 1px solid var(--sp-border);
}

.result-hero > div:first-child > span,
.metric > span,
.metric > small {
  color: var(--sp-ink-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.result-hero > div:first-child > strong {
  color: var(--sp-unmet);
  font-size: 54px;
  letter-spacing: -0.05em;
  line-height: 1;
}

.result-hero > div:first-child > small {
  margin-top: 8px;
  color: var(--sp-ink-secondary);
}

.test-metrics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
}

.metric {
  display: flex;
  min-width: 0;
  flex-direction: column;
  justify-content: center;
  padding: 24px;
  border-right: 1px solid var(--sp-border);
}

.metric:last-child {
  border-right: 0;
}

.metric > strong {
  margin: 3px 0;
  font-family: var(--sp-font-mono);
  font-size: 24px;
}

.finding-banner {
  border-left-color: var(--sp-unmet);
}

.results-stack .requirement-row {
  border-left: 3px solid transparent;
}

.results-stack .result-unmet {
  border-left-color: var(--sp-unmet);
  background: var(--sp-unmet-bg);
}

.results-stack .result-verified {
  border-left-color: var(--sp-verified-border);
}

.expected-actual {
  display: grid;
  margin-bottom: 24px;
  border: 1px solid var(--sp-border-strong);
  background: var(--sp-surface);
  grid-template-columns: 1fr 1fr;
}

.expected-actual > div {
  min-height: 180px;
  padding: 22px;
  border-right: 1px solid var(--sp-border);
}

.expected-actual > div:last-child {
  border-right: 0;
  border-left: 3px solid var(--sp-unmet);
  background: var(--sp-unmet-bg);
}

.expected-actual span {
  color: var(--sp-ink-muted);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}

.expected-actual h2 {
  margin: 8px 0;
}

.expected-actual p {
  margin: 0;
  color: var(--sp-ink-secondary);
}

.tab-list {
  display: flex;
  overflow-x: auto;
  border-bottom: 1px solid var(--sp-ink);
}

.tab-list button {
  min-height: 48px;
  flex: 1 0 auto;
  border: 0;
  border-right: 1px solid var(--sp-border);
  padding: 10px 13px;
  background: var(--sp-surface);
  font-size: 12px;
  font-weight: 700;
}

.tab-list button.is-active {
  box-shadow: inset 0 -3px 0 var(--sp-cobalt);
  background: var(--sp-cobalt-soft);
  color: var(--sp-cobalt);
}

.tab-panel {
  min-height: 280px;
  background: var(--sp-surface-raised);
}

.tab-panel pre {
  min-height: 280px;
  border-top: 0;
}

.evidence-explanation {
  padding: 24px;
}

.evidence-explanation > p:not(.provenance-label) {
  color: var(--sp-ink-secondary);
}

.reproduction-list {
  margin: 0;
  padding: 24px 24px 24px 52px;
}

.reproduction-list li {
  padding: 9px 0 9px 8px;
  border-bottom: 1px solid var(--sp-border);
}

.mode-list {
  display: grid;
}

.mode-list label {
  display: flex;
  min-height: 74px;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--sp-border);
  padding: 14px 20px;
  cursor: pointer;
}

.mode-list label.is-selected {
  border-left: 3px solid var(--sp-cobalt);
  background: var(--sp-cobalt-soft);
}

.mode-list label:has(input:disabled) {
  cursor: not-allowed;
  color: var(--sp-ink-muted);
}

.mode-list input {
  width: 18px;
  height: 18px;
  accent-color: var(--sp-cobalt);
}

.mode-list span {
  display: flex;
  flex-direction: column;
}

.mode-list small {
  color: var(--sp-ink-muted);
}

.section-copy {
  padding: 20px 20px 0;
  color: var(--sp-ink-secondary);
}

.repair-steps {
  margin: 0;
  padding: 10px 24px 22px 58px;
}

.repair-steps li {
  padding: 8px 0;
}

.file-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
  border-top: 1px solid var(--sp-border);
}

.file-list span {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-right: 1px solid var(--sp-border);
  font-family: var(--sp-font-mono);
  font-size: 11px;
}

.approval-boundary {
  justify-content: flex-start;
}

.diff-section {
  overflow: hidden;
}

.sticky-file {
  position: sticky;
  z-index: 2;
  top: var(--sp-topbar-height);
  background: var(--sp-surface);
}

.diff-view {
  display: grid;
  overflow-x: auto;
  background: var(--sp-code);
  color: var(--sp-code-text);
  grid-template-columns: repeat(2, minmax(380px, 1fr));
}

.diff-column {
  min-width: 0;
  border-right: 1px solid var(--sp-code-border);
}

.diff-header {
  padding: 9px 14px;
  border-bottom: 1px solid var(--sp-code-border);
  color: var(--sp-code-muted);
  font-family: var(--sp-font-mono);
  font-size: 11px;
}

.diff-column code {
  display: block;
  min-height: 220px;
  padding: 12px 0;
  font-size: 11px;
  line-height: 20px;
}

.diff-column .line {
  display: block;
  min-width: max-content;
  padding: 0 14px;
  white-space: pre;
}

.diff-column .removed {
  background: var(--sp-diff-remove);
}

.diff-column .added {
  background: var(--sp-diff-add);
}

.rationale-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
}

.rationale-grid > div {
  min-height: 110px;
  padding: 18px;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
}

.rationale-grid > div:nth-child(even) {
  border-right: 0;
}

.rationale-grid p {
  margin: 6px 0 0;
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.verified-hero {
  border-color: var(--sp-verified-border);
  border-top-color: var(--sp-verified);
}

.verified-hero > div:first-child > strong {
  color: var(--sp-verified);
}

.before-after {
  display: grid;
  min-height: 140px;
  grid-template-columns: 1fr auto 1fr;
  gap: 20px;
  align-items: center;
  margin-bottom: 24px;
  border: 1px solid var(--sp-border-strong);
  padding: 20px;
  background: var(--sp-surface);
  text-align: center;
}

.before-after > div {
  display: flex;
  flex-direction: column;
}

.before-after span,
.before-after small {
  color: var(--sp-ink-muted);
  font-size: 11px;
  text-transform: uppercase;
}

.before-after strong {
  font-size: 32px;
}

.comparison-status {
  display: flex;
  align-items: flex-end;
  flex-direction: column;
  gap: 6px;
}

.comparison-status > span {
  color: var(--sp-ink-muted);
  font-family: var(--sp-font-mono);
  font-size: 10px;
}

.state-key {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  border-top: 1px solid var(--sp-border);
}

.state-key span {
  min-height: 54px;
  padding: 15px;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
  color: var(--sp-ink-secondary);
  font-size: 12px;
}

.report-seal {
  border-color: var(--sp-verified-border);
  border-left-color: var(--sp-verified);
  background: var(--sp-verified-bg);
  color: var(--sp-verified);
}

.report-document {
  border: 1px solid var(--sp-ink);
  background: var(--sp-surface-raised);
}

.report-document > section {
  padding: 28px;
  border-bottom: 1px solid var(--sp-border);
}

.report-document > section:last-child {
  border-bottom: 0;
}

.report-document h2 {
  margin-bottom: 8px;
  font-size: 22px;
}

.report-document > section > p:last-child {
  margin: 0;
  color: var(--sp-ink-secondary);
}

.report-requirements {
  display: grid;
  border-top: 1px solid var(--sp-border);
}

.report-requirements > div {
  display: grid;
  min-height: 60px;
  grid-template-columns: 70px minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
  border-bottom: 1px solid var(--sp-border);
  font-size: 13px;
}

.report-requirements > div > span {
  font-family: var(--sp-font-mono);
  font-size: 11px;
}

.report-table {
  display: grid;
  border-top: 1px solid var(--sp-ink);
  border-left: 1px solid var(--sp-border);
}

.report-table > div {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
}

.report-table > div > * {
  min-height: 50px;
  padding: 14px;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
  font-size: 12px;
}

.report-table > div:first-child {
  background: var(--sp-neutral-bg);
}

.provenance {
  background: var(--sp-surface);
}

.provenance dl,
.publish-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  border-top: 1px solid var(--sp-border);
  border-left: 1px solid var(--sp-border);
}

.provenance dl > div,
.publish-list > div {
  min-height: 78px;
  padding: 12px 14px;
  border-right: 1px solid var(--sp-border);
  border-bottom: 1px solid var(--sp-border);
}

.provenance dt,
.publish-list dt {
  color: var(--sp-ink-muted);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.provenance dd,
.publish-list dd {
  margin: 5px 0 0;
  overflow-wrap: anywhere;
  font-size: 12px;
}

.publish-list {
  border: 0;
  border-bottom: 1px solid var(--sp-border);
}

.publish-summary .permissions-box {
  margin: 20px;
}

.not-found {
  width: min(100% - 32px, 720px);
  margin: 0 auto;
  padding: 15vh 0;
}

.not-found h1 {
  font-size: 42px;
}

@media (max-width: 1279px) {
  :root {
    --sp-stage-rail-width: 208px;
  }

  .run-grid {
    grid-template-columns: var(--sp-stage-rail-width) minmax(0, var(--sp-content-max));
    justify-content: center;
  }

  .verification-brief {
    display: none;
  }

  .run-basis .repo-name {
    display: none;
  }
}

@media (max-width: 1023px) {
  .run-header {
    height: 72px;
    padding: 0 20px;
  }

  .run-header > .wordmark,
  .run-basis,
  .autosave {
    display: none;
  }

  .mobile-run-title {
    display: flex;
    min-width: 0;
    flex-direction: column;
    order: 1;
  }

  .run-actions {
    order: 2;
    margin-left: auto;
  }

  .mobile-run-title span {
    color: var(--sp-cobalt);
    font-size: 11px;
    font-weight: 750;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .mobile-run-title strong {
    overflow: hidden;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .run-grid {
    display: block;
    width: min(100% - 48px, 720px);
    min-height: auto;
    padding: 0;
  }

  .stage-rail {
    position: static;
    max-height: none;
    margin: 16px 0 0;
    overflow: visible;
    border: 1px solid var(--sp-border-strong);
  }

  .stage-rail-heading {
    height: auto;
    padding: 12px 14px;
  }

  .stage-rail ol {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .stage-item {
    min-height: 58px;
    border-right: 1px solid var(--sp-border);
    border-bottom: 0;
    border-left: 0;
  }

  .stage-link {
    min-height: 58px;
    justify-content: center;
    padding: 12px 6px;
  }

  .stage-link > span {
    display: none;
  }

  .stage-item.is-current,
  .stage-item.needs-attention {
    box-shadow: inset 0 -3px 0 var(--sp-cobalt);
    border-left: 0;
  }

  .run-main {
    padding-top: 36px;
  }

  .global-header {
    padding: 0 20px;
  }

  .global-header > nav {
    margin-left: 28px;
  }

  .first-use-main,
  .returning-main {
    width: min(100% - 48px, 900px);
  }

  .run-card {
    grid-template-columns: 125px minmax(0, 1fr);
  }

  .run-card > .button {
    grid-column: 2;
    justify-self: start;
  }
}

@media (max-width: 767px) {
  .global-header {
    height: 64px;
    padding: 0 16px;
  }

  .global-header > nav {
    display: none;
  }

  .global-actions {
    gap: 0;
  }

  .global-actions button:first-child {
    display: none;
  }

  .first-use-main,
  .returning-main {
    width: calc(100% - 32px);
    padding: 44px 0 64px;
  }

  .first-use-hero {
    padding: 12px 0 40px;
  }

  .first-use-hero h1 {
    font-size: 42px;
  }

  .hero-actions,
  .hero-actions .button {
    width: 100%;
  }

  .lifecycle-preview ol {
    grid-template-columns: 1fr;
  }

  .lifecycle-preview li {
    min-height: auto;
    border-right: 0;
    border-bottom: 1px solid var(--sp-border);
  }

  .dashboard-title-row {
    align-items: flex-start;
    flex-direction: column;
  }

  .dashboard-title-row h1 {
    font-size: 34px;
  }

  .run-card {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .run-card > .button {
    width: 100%;
    grid-column: 1;
  }

  .dashboard-analytics {
    grid-template-columns: 1fr;
  }

  .dashboard-analytics > div {
    min-height: 88px;
    border-right: 0;
    border-bottom: 1px solid var(--sp-border);
  }

  .run-header {
    height: 72px;
    padding: 0 16px;
  }

  .save-exit {
    width: 44px;
    overflow: hidden;
    color: transparent;
    gap: 0;
  }

  .save-exit svg {
    color: var(--sp-ink);
  }

  .run-grid {
    width: calc(100% - 32px);
  }

  .stage-rail {
    margin-top: 12px;
  }

  .stage-rail-heading {
    display: none;
  }

  .stage-rail ol {
    grid-template-columns: repeat(6, 1fr);
  }

  .stage-item {
    min-width: 0;
  }

  .stage-link {
    padding: 10px 4px;
  }

  .run-main {
    padding: 28px 0 112px;
  }

  .stage-intro {
    margin-bottom: 24px;
    padding-bottom: 24px;
  }

  .stage-intro h1 {
    font-size: 30px;
  }

  .action-zone {
    position: sticky;
    z-index: 20;
    bottom: 0;
    margin-right: -16px;
    margin-left: -16px;
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--sp-ink);
    background: var(--sp-canvas);
  }

  .action-bar,
  .secondary-actions {
    width: 100%;
    align-items: stretch;
    flex-direction: column;
  }

  .action-bar > .button-primary {
    width: 100%;
  }

  .desktop-required .button-primary,
  .desktop-only {
    display: none;
  }

  .mobile-handoff {
    display: block;
    margin: 0 0 10px;
    border-left: 3px solid var(--sp-warning);
    padding: 10px 12px;
    background: var(--sp-warning-bg);
    color: var(--sp-warning);
    font-size: 13px;
    font-weight: 650;
  }

  .secondary-actions .button {
    width: 100%;
  }

  .source-grid,
  .facts-grid,
  .summary-line,
  .result-hero,
  .expected-actual,
  .provenance dl,
  .publish-list,
  .plan-detail-grid,
  .rationale-grid,
  .state-key {
    grid-template-columns: 1fr;
  }

  .source-option,
  .facts-grid > div,
  .summary-line > span,
  .expected-actual > div,
  .plan-detail-grid > div,
  .rationale-grid > div {
    border-right: 0;
    border-bottom: 1px solid var(--sp-border);
  }

  .source-option {
    min-height: 130px;
  }

  .result-hero > div:first-child {
    border-right: 0;
    border-bottom: 1px solid var(--sp-border);
  }

  .test-metrics {
    grid-template-columns: repeat(2, 1fr);
  }

  .requirement-row {
    grid-template-columns: 1fr;
  }

  .requirement-method,
  .comparison-status {
    align-items: flex-start;
    text-align: left;
  }

  .expected-actual > div:last-child {
    border-left-width: 0;
    border-top: 3px solid var(--sp-unmet);
  }

  .live-summary {
    align-items: flex-start;
    flex-direction: column;
  }

  .permission-block,
  .approval-boundary,
  .permissions-box {
    align-items: flex-start;
    flex-direction: column;
  }

  .diff-view {
    grid-template-columns: minmax(580px, 1fr);
  }

  .diff-column:first-child {
    display: none;
  }

  .report-document > section {
    padding: 20px;
  }

  .report-requirements > div {
    grid-template-columns: 58px 1fr;
  }

  .report-requirements .status-chip {
    grid-column: 2;
    justify-self: start;
  }

  .report-table {
    overflow-x: auto;
  }

  .report-table > div {
    min-width: 580px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}

@media (prefers-contrast: more) {
  :root {
    --sp-border: #777673;
    --sp-ink-muted: #444343;
  }
}
```

## Canonical Superdesign token CSS

```css
:root {
  color-scheme: light;

  --sp-canvas: #e3e2de;
  --sp-surface: #f4f3ef;
  --sp-surface-raised: #ffffff;
  --sp-ink: #141414;
  --sp-ink-secondary: #444343;
  --sp-ink-muted: #6a6966;
  --sp-ink-decorative: #7a7a7a;
  --sp-border: #c7c7c7;
  --sp-border-strong: #8d8c88;
  --sp-cobalt: #1351aa;
  --sp-cobalt-hover: #0f3f86;
  --sp-cobalt-soft: #dce6f3;
  --sp-cobalt-border: #8dabd1;

  --sp-verified: #176b45;
  --sp-verified-bg: #dfeee5;
  --sp-verified-border: #9dc8af;
  --sp-unmet: #962f2a;
  --sp-unmet-bg: #f1dedb;
  --sp-unmet-border: #d9aaa4;
  --sp-warning: #805500;
  --sp-warning-bg: #efe4c7;
  --sp-warning-border: #d8bf82;
  --sp-neutral: #4e545b;
  --sp-neutral-bg: #e9eaeb;
  --sp-neutral-border: #c4c7ca;

  --sp-code: #141414;
  --sp-code-text: #f1f0ec;
  --sp-code-muted: #b8b6b0;
  --sp-code-border: #3b3b3b;
  --sp-diff-add: #18462f;
  --sp-diff-add-soft: #ddede3;
  --sp-diff-remove: #562622;
  --sp-diff-remove-soft: #f0dbd8;

  --sp-font-ui:
    'General Sans', 'Aileron', 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
    'Segoe UI', sans-serif;
  --sp-font-mono: 'IBM Plex Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;

  --sp-space-1: 4px;
  --sp-space-2: 8px;
  --sp-space-3: 12px;
  --sp-space-4: 16px;
  --sp-space-5: 20px;
  --sp-space-6: 24px;
  --sp-space-8: 32px;
  --sp-space-10: 40px;
  --sp-space-12: 48px;
  --sp-space-16: 64px;
  --sp-space-20: 80px;

  --sp-radius: 0px;
  --sp-border-width: 1px;
  --sp-topbar-height: 56px;
  --sp-stage-rail-width: 240px;
  --sp-brief-rail-width: 288px;
  --sp-content-max: 840px;
  --sp-shell-max: 1536px;

  --sp-duration-fast: 150ms;
  --sp-duration-base: 220ms;
  --sp-duration-overlay: 300ms;
  --sp-ease: linear;
  --sp-focus: 0 0 0 3px #1351aa, 0 0 0 5px #e3e2de;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  background: var(--sp-canvas);
  color: var(--sp-ink);
  font-family: var(--sp-font-ui);
}

body {
  margin: 0;
  min-width: 320px;
  background: var(--sp-canvas);
  color: var(--sp-ink);
  font-family: var(--sp-font-ui);
  line-height: 1.5;
  text-rendering: optimizeLegibility;
}

button,
input,
select,
textarea {
  border-radius: var(--sp-radius);
  font: inherit;
}

button,
a,
input,
select,
textarea,
[tabindex] {
  transition-duration: var(--sp-duration-fast);
  transition-property: color, background-color, border-color, opacity;
  transition-timing-function: var(--sp-ease);
}

:focus-visible {
  outline: none;
  box-shadow: var(--sp-focus);
}

code,
pre,
kbd,
samp {
  font-family: var(--sp-font-mono);
}

::selection {
  background: var(--sp-cobalt);
  color: #ffffff;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}

@media (prefers-contrast: more) {
  :root {
    --sp-border: #777673;
    --sp-ink-muted: #444343;
  }
}
```

## Approved design-system specification

```markdown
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
```
