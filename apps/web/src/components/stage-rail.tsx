import { Check, Circle, Diamond, LockKeyhole, Minus } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import type { DemoView } from '@/lib/demo-journey';
import { STAGES, type VerificationStage } from '@/lib/stage-guard';

const STAGE_LABELS: Record<VerificationStage, string> = {
  project: 'Project',
  intent: 'Intent',
  plan: 'Plan',
  verify: 'Verify',
  resolve: 'Resolve',
  report: 'Report',
};

const STAGE_ROUTES: Record<VerificationStage, DemoView> = {
  project: 'project-pinned',
  intent: 'intent-review',
  plan: 'plan',
  verify: 'results',
  resolve: 'resolve-evidence',
  report: 'report',
};

const prerequisiteFor = (stage: VerificationStage, current: VerificationStage) => {
  if (stage === 'intent') return 'Confirm the source first.';
  if (stage === 'plan') return 'Confirm requirements first.';
  if (stage === 'verify') return 'Authorize the plan first.';
  if (stage === 'resolve') return 'Complete verification first.';
  if (stage === 'report' && current === 'resolve')
    return 'Complete Resolve or choose a partial report.';
  if (stage === 'report') return 'Reach a terminal run first.';
  return 'Complete the current stage first.';
};

export function StageRail({
  current,
  view,
  cleanRun = false,
}: {
  current: VerificationStage;
  view: DemoView;
  cleanRun?: boolean;
}) {
  const currentIndex = STAGES.indexOf(current);
  const resultsNeedAttention = view === 'results';

  return (
    <nav className="stage-rail" aria-label="Verification stages">
      <div className="stage-rail-heading">Verification flow</div>
      <ol>
        {STAGES.map((stage, index) => {
          const label = STAGE_LABELS[stage];
          const complete = index < currentIndex;
          const active = stage === current;
          const skipped = cleanRun && stage === 'resolve';
          const needsAttention = resultsNeedAttention && stage === 'resolve';
          const locked = index > currentIndex && !needsAttention && !skipped;
          const Icon = complete
            ? Check
            : active
              ? Circle
              : needsAttention
                ? Diamond
                : skipped
                  ? Minus
                  : LockKeyhole;

          return (
            <li
              key={stage}
              className={[
                'stage-item',
                complete ? 'is-complete' : '',
                active ? 'is-current' : '',
                locked ? 'is-locked' : '',
                needsAttention ? 'needs-attention' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {locked ? (
                <div className="stage-link" aria-disabled="true">
                  <Icon aria-hidden="true" size={17} />
                  <span>
                    <strong>{label}</strong>
                    <small>{prerequisiteFor(stage, current)}</small>
                  </span>
                </div>
              ) : (
                <Link
                  className="stage-link"
                  href={`/demo/${STAGE_ROUTES[stage]}` as Route}
                  aria-label={label}
                  aria-current={active ? 'step' : undefined}
                >
                  <Icon aria-hidden="true" size={17} />
                  <span>
                    <strong>{label}</strong>
                    <small>
                      {complete
                        ? 'Complete · View'
                        : needsAttention
                          ? '2 findings · Needs attention'
                          : skipped
                            ? 'Skipped'
                            : active
                              ? 'Current stage'
                              : 'Available'}
                    </small>
                  </span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
