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
