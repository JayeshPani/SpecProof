# Shared UI components

## Repository UI profile

- Framework: React 19 with the Next.js 16 App Router.
- Component system: custom, accessibility-first React components; no third-party component library.
- Styling: one global vanilla-CSS design system with Superdesign tokens and semantic class variants.
- Icons: lucide-react, always paired with labels for semantic state.

## StatusChip and SystemErrorChip

- File: `apps/web/src/components/status-chip.tsx`
- Purpose: semantic requirement and system-state labels. Every outcome uses both icon and text.
- Props: `status: RequirementStatus` for `StatusChip`; no props for `SystemErrorChip`.

```tsx
import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  CircleMinus,
  CircleSlash2,
  XCircle,
} from 'lucide-react';

import type { RequirementStatus } from '@/lib/demo-journey';

const STATUS_META = {
  verified: { label: 'Verified', Icon: CheckCircle2 },
  unmet: { label: 'Unmet', Icon: XCircle },
  inconclusive: { label: 'Inconclusive', Icon: CircleHelp },
  not_run: { label: 'Not run', Icon: CircleMinus },
  out_of_scope: { label: 'Out of scope', Icon: CircleSlash2 },
} satisfies Record<RequirementStatus, { label: string; Icon: typeof AlertTriangle }>;

export function StatusChip({ status }: { status: RequirementStatus }) {
  const { label, Icon } = STATUS_META[status];

  return (
    <span className={`status-chip status-${status}`}>
      <Icon aria-hidden="true" size={14} strokeWidth={2} />
      {label}
    </span>
  );
}

export function SystemErrorChip() {
  return (
    <span className="status-chip status-system-error">
      <AlertTriangle aria-hidden="true" size={14} strokeWidth={2} />
      System error
    </span>
  );
}
```

## Reusable CSS primitives

Buttons, banners, inputs, status chips, metrics, disclosures, tabs, code surfaces, sticky action zones, and the mobile desktop-handoff notice are shared CSS primitives in `apps/web/src/app/globals.css`. Their full implementation is included in `theme.md`.
