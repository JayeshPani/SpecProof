import { GitBranch, History, ShieldCheck } from 'lucide-react';

import type { DemoView } from '@/lib/demo-journey';

const coverageForView = (view: DemoView) => {
  if (view === 'resolve-complete' || view === 'report' || view === 'publish')
    return '100% · 4 of 4';
  if (
    view === 'results' ||
    view === 'resolve-evidence' ||
    view === 'resolve-proposal' ||
    view === 'resolve-patch'
  ) {
    return '50% · 2 of 4';
  }
  return 'Pre-run';
};

export function VerificationBrief({ view }: { view: DemoView }) {
  const sourcePending = view === 'project-connect';

  return (
    <aside className="verification-brief" aria-labelledby="brief-title">
      <div className="brief-heading">
        <p className="eyebrow">Pinned context</p>
        <h2 id="brief-title">Verification Brief</h2>
      </div>

      <dl className="brief-list">
        <div>
          <dt>Repository</dt>
          <dd>{sourcePending ? 'Not pinned' : 'jayesh/sample-auth-app'}</dd>
        </div>
        <div>
          <dt>Branch</dt>
          <dd>{sourcePending ? 'Selected on import' : 'feature/password-reset'}</dd>
        </div>
        <div>
          <dt>Commit</dt>
          <dd className="mono">{sourcePending ? 'Pending' : 'c19e5b2'}</dd>
        </div>
        <div>
          <dt>Contract</dt>
          <dd>{sourcePending ? 'Not generated' : 'v1 · 4 in scope'}</dd>
        </div>
        <div>
          <dt>Run / report</dt>
          <dd>Run v2 · Report v1</dd>
        </div>
        <div>
          <dt>Intent coverage</dt>
          <dd>{coverageForView(view)}</dd>
        </div>
      </dl>

      <div className="boundary-note">
        <ShieldCheck aria-hidden="true" size={18} />
        <p>
          Execution uses an isolated, offline sandbox. The repository is unchanged until you
          separately confirm pull-request publication.
        </p>
      </div>

      <button className="text-button" type="button">
        <History aria-hidden="true" size={16} />
        View version history
      </button>
      <div className="brief-basis">
        <GitBranch aria-hidden="true" size={15} /> Immutable basis retained with every report
      </div>
    </aside>
  );
}
