import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock3,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  FolderGit2,
  Info,
  Link2,
  LockKeyhole,
  Play,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useState } from 'react';

import {
  DEMO_REQUIREMENTS,
  getCoverageSummary,
  getDemoSnapshot,
  getStagePresentation,
  type DemoView,
} from '@/lib/demo-journey';

import { SubmissionNotice } from './demo-disclosure';
import { StatusChip, SystemErrorChip } from './status-chip';

export type OperationalState =
  | 'default'
  | 'connecting'
  | 'reconnecting'
  | 'polling'
  | 'waiting'
  | 'cancelled'
  | 'system-error'
  | 'drift'
  | 'completed';

function PrimaryAction({ view, disabled = false }: { view: DemoView; disabled?: boolean }) {
  const presentation = getStagePresentation(view);
  const nextPath =
    view === 'publish'
      ? '/demo/dashboard-resume?state=completed'
      : `/demo/${presentation.nextView}`;
  const href = disabled ? undefined : (nextPath as Route);

  return (
    <Link
      className={`button button-primary${disabled ? ' is-disabled' : ''}`}
      href={(href ?? '#') as Route}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={disabled ? (event) => event.preventDefault() : undefined}
    >
      {presentation.primaryAction}
      <ArrowRight aria-hidden="true" size={18} />
    </Link>
  );
}

function ActionBar({
  view,
  children,
  disabled = false,
  reason,
  requiresDesktop = false,
}: {
  view: DemoView;
  children?: React.ReactNode;
  disabled?: boolean;
  reason?: string;
  requiresDesktop?: boolean;
}) {
  return (
    <div className={`action-zone${requiresDesktop ? ' desktop-required' : ''}`}>
      {reason ? <p className="action-reason">{reason}</p> : null}
      {requiresDesktop ? (
        <p className="mobile-handoff" role="status">
          Continue on a desktop to review and approve this sandbox patch safely.
        </p>
      ) : null}
      <div className="action-bar">
        <PrimaryAction view={view} disabled={disabled} />
        <div className="secondary-actions">{children}</div>
      </div>
    </div>
  );
}

function Intro({ view }: { view: DemoView }) {
  const presentation = getStagePresentation(view);
  return (
    <header className="stage-intro">
      <p className="eyebrow">{presentation.eyebrow}</p>
      <h1 tabIndex={-1}>{presentation.title}</h1>
      <p className="lede">{presentation.summary}</p>
    </header>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function SystemErrorBanner() {
  return (
    <div className="banner banner-error" role="alert">
      <AlertTriangle aria-hidden="true" size={22} />
      <div>
        <SystemErrorChip />
        <h2>Runner connection ended before evidence settled</h2>
        <p>
          No requirement conclusion was reached. The pinned source, generated tests, and completed
          baseline evidence were preserved. Retry this phase when the runner is available.
        </p>
        <button type="button" className="button button-secondary">
          <RefreshCw aria-hidden="true" size={16} /> Retry current phase
        </button>
      </div>
    </div>
  );
}

function ProjectConnect() {
  const [source, setSource] = useState<'github' | 'zip' | 'demo'>('github');
  return (
    <>
      <Intro view="project-connect" />
      <section className="task-section" aria-labelledby="source-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Source</p>
            <h2 id="source-heading">Choose one project source</h2>
          </div>
          <span className="step-state">Required</span>
        </div>
        <div className="source-grid" role="radiogroup" aria-label="Project source">
          {(
            [
              [
                'github',
                FolderGit2,
                'GitHub repository',
                'Install the narrowly scoped GitHub App.',
              ],
              ['zip', Upload, 'ZIP upload', 'Upload a validated, immutable source bundle.'],
              [
                'demo',
                Play,
                'Demonstration repository',
                'Use the password-reset acceptance journey.',
              ],
            ] as const
          ).map(([value, Icon, title, body]) => (
            <button
              className={`source-option${source === value ? ' is-selected' : ''}`}
              key={value}
              type="button"
              role="radio"
              aria-checked={source === value}
              onClick={() => setSource(value)}
            >
              <Icon aria-hidden="true" size={22} />
              <strong>{title}</strong>
              <span>{body}</span>
            </button>
          ))}
        </div>

        {source === 'github' ? (
          <div className="form-stack">
            <div className="connected-row">
              <FolderGit2 aria-hidden="true" size={18} />
              <span>
                Connected as <strong>jayeshpani</strong>
              </span>
              <button className="text-button" type="button">
                Change account
              </button>
            </div>
            <label>
              Repository
              <select defaultValue="jayesh/sample-auth-app">
                <option>jayesh/sample-auth-app</option>
                <option>jayesh/checkout-api</option>
              </select>
            </label>
            <label>
              Branch
              <select defaultValue="feature/password-reset">
                <option>feature/password-reset</option>
                <option>main</option>
              </select>
            </label>
            <p className="helper-text">
              The head commit will be resolved and pinned when the repository is imported.
            </p>
          </div>
        ) : source === 'zip' ? (
          <div className="upload-zone">
            <Upload aria-hidden="true" size={24} />
            <strong>Choose a ZIP archive</strong>
            <span>Up to 500 MB compressed; paths and symlinks are validated before ingestion.</span>
            <input type="file" accept=".zip,application/zip" aria-label="ZIP archive" />
          </div>
        ) : (
          <div className="banner banner-info">
            <Info aria-hidden="true" size={20} />
            <div>
              <strong>Password-reset demonstration</strong>
              <p>FastAPI · Python 3.11 · Pytest · SQLite · four requirements</p>
            </div>
          </div>
        )}
      </section>
      <ActionBar view="project-connect">
        <button className="button button-tertiary" type="button">
          Save &amp; exit
        </button>
      </ActionBar>
    </>
  );
}

function ProjectPinned() {
  return (
    <>
      <Intro view="project-pinned" />
      <section className="outcome-strip outcome-neutral" aria-label="Pinned source summary">
        <CheckCircle2 aria-hidden="true" size={28} />
        <div>
          <strong>Immutable source snapshot ready</strong>
          <span>feature/password-reset at c19e5b2 · imported 17 Jul 2026, 16:48 IST</span>
        </div>
      </section>
      <section className="task-section" aria-labelledby="import-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Import summary</p>
            <h2 id="import-heading">SpecProof found a supported project</h2>
          </div>
        </div>
        <ol className="phase-list compact">
          {[
            'GitHub authorization confirmed',
            'Source imported and pinned',
            'Stack detected',
            'Project map created',
          ].map((phase) => (
            <li key={phase}>
              <Check aria-hidden="true" size={17} />
              <span>{phase}</span>
              <small>Complete</small>
            </li>
          ))}
        </ol>
        <div className="facts-grid">
          <div>
            <span>Framework</span>
            <strong>FastAPI</strong>
          </div>
          <div>
            <span>Runtime</span>
            <strong>Python 3.11</strong>
          </div>
          <div>
            <span>Test runner</span>
            <strong>Pytest · 14 tests</strong>
          </div>
          <div>
            <span>Data</span>
            <strong>SQLite</strong>
          </div>
        </div>
        <details className="disclosure">
          <summary>
            <FileCode2 aria-hidden="true" size={17} /> View full project map
          </summary>
          <pre aria-label="Project map">
            <code>{`app/\n├── auth.py      # reset-token issue and validation\n├── models.py    # user persistence\n└── main.py\ntests/\n└── test_auth.py # 14 existing tests`}</code>
          </pre>
        </details>
        <details className="alternate-state">
          <summary>Import recovery pattern</summary>
          <div className="banner banner-warning">
            <AlertTriangle aria-hidden="true" size={19} />
            <p>
              If import fails, the selected repository and branch remain saved. The error names the
              failing check and offers <strong>Retry import</strong> or{' '}
              <strong>Switch source</strong>.
            </p>
          </div>
        </details>
      </section>
      <ActionBar view="project-pinned" />
    </>
  );
}

function IntentDescribe() {
  return (
    <>
      <Intro view="intent-describe" />
      <section className="task-section" aria-labelledby="intent-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Original request</p>
            <h2 id="intent-heading">What did you ask the code to do?</h2>
          </div>
          <span className="autosave-inline">Saved just now</span>
        </div>
        <label className="field-label" htmlFor="intent-text">
          Feature request
        </label>
        <textarea
          id="intent-text"
          className="intent-textarea"
          defaultValue="Add a secure password-reset flow. Reset links must expire after 30 minutes, work only once, and issuing a new link must invalidate every earlier link. Do not reveal whether an email address has an account."
        />
        <p className="helper-text">
          SpecProof turns this into editable Requirements to verify. It does not change code at this
          stage.
        </p>
        <details className="disclosure context-disclosure">
          <summary>
            <Link2 aria-hidden="true" size={17} /> Add supporting context
          </summary>
          <div className="context-list">
            {[
              'Issue description',
              'Product requirements document',
              'Codex transcript',
              'Acceptance criteria',
              'Pull-request description',
            ].map((item) => (
              <button className="context-row" type="button" key={item}>
                <FileText aria-hidden="true" size={16} /> {item} <span>Attach</span>
              </button>
            ))}
          </div>
        </details>
      </section>
      <ActionBar view="intent-describe">
        <button className="button button-tertiary" type="button">
          Save &amp; exit
        </button>
      </ActionBar>
    </>
  );
}

function IntentReview() {
  const [decisionResolved, setDecisionResolved] = useState(false);

  return (
    <>
      <Intro view="intent-review" />
      <section className="task-section" aria-labelledby="requirements-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Intent Contract v1</p>
            <h2 id="requirements-heading">Requirements to verify</h2>
          </div>
          {!decisionResolved ? (
            <span className="attention-count">1 decision needed</span>
          ) : (
            <span className="step-state">4 confirmed</span>
          )}
        </div>

        {!decisionResolved ? (
          <article className="requirement-card needs-decision">
            <div className="requirement-topline">
              <span className="requirement-id">INFERRED-01</span>
              <span className="status-chip status-inconclusive">
                <AlertTriangle aria-hidden="true" size={14} /> Review needed
              </span>
            </div>
            <h3>End active sessions after password reset</h3>
            <p>A completed reset may need to revoke other active sessions for the account.</p>
            <p className="provenance-label">
              <Info aria-hidden="true" size={14} /> Model-inferred from the security context · not
              part of coverage until accepted
            </p>
            <div className="decision-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setDecisionResolved(true)}
              >
                Accept
              </button>
              <button type="button" className="button button-tertiary">
                Edit
              </button>
              <button
                type="button"
                className="button button-tertiary"
                onClick={() => setDecisionResolved(true)}
              >
                Optional
              </button>
              <button
                type="button"
                className="button button-tertiary"
                aria-label="Remove inferred requirement"
                onClick={() => setDecisionResolved(true)}
              >
                Remove
              </button>
            </div>
          </article>
        ) : (
          <div className="banner banner-info" role="status">
            <Check aria-hidden="true" size={18} />
            <p>The inferred item was removed. The original four requirements remain unchanged.</p>
          </div>
        )}

        <div className="requirement-stack">
          {DEMO_REQUIREMENTS.map((requirement) => (
            <article className="requirement-row" key={requirement.id}>
              <div>
                <span className="requirement-id">{requirement.id}</span>
                <h3>{requirement.title}</h3>
                <p>{requirement.statement}</p>
              </div>
              <div className="requirement-method">
                <span>Accepted</span>
                <small>Acceptance test + existing evidence</small>
              </div>
            </article>
          ))}
        </div>
      </section>
      <ActionBar
        view="intent-review"
        disabled={!decisionResolved}
        reason={!decisionResolved ? 'Resolve the inferred requirement to continue.' : undefined}
      >
        <button className="button button-tertiary" type="button">
          Edit original request
        </button>
      </ActionBar>
    </>
  );
}

function PlanView() {
  return (
    <>
      <Intro view="plan" />
      <div className="summary-line" aria-label="Verification plan summary">
        <span>
          <strong>4</strong> requirements
        </span>
        <span>
          <strong>14</strong> existing tests
        </span>
        <span>
          <strong>4</strong> acceptance tests
        </span>
        <span>
          <ShieldCheck aria-hidden="true" size={16} /> Isolated sandbox
        </span>
      </div>
      <div className="banner banner-warning">
        <AlertTriangle aria-hidden="true" size={20} />
        <div>
          <strong>Generated test data</strong>
          <p>
            Temporary accounts and reset tokens are created only inside the disposable SQLite
            sandbox.
          </p>
        </div>
      </div>
      <div className="no-blockers">
        <CheckCircle2 aria-hidden="true" size={18} />
        <span>
          <strong>No blocking issues.</strong> This supported lockfile can be prepared offline.
        </span>
      </div>
      <section className="task-section" aria-labelledby="plan-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Evidence map</p>
            <h2 id="plan-heading">Review what will run</h2>
          </div>
        </div>
        <div className="plan-list">
          {DEMO_REQUIREMENTS.map((requirement, index) => (
            <details className="plan-row" key={requirement.id} open={index === 0}>
              <summary>
                <span>
                  <span className="requirement-id">{requirement.id}</span>
                  <strong>{requirement.title}</strong>
                </span>
                <ChevronDown aria-hidden="true" size={18} />
              </summary>
              <div className="plan-detail-grid">
                <div>
                  <span>Relevant files</span>
                  <code>app/auth.py · app/models.py</code>
                </div>
                <div>
                  <span>Existing evidence</span>
                  <p>
                    {index === 0
                      ? 'Request endpoint and email response tests.'
                      : 'No acceptance-level proof.'}
                  </p>
                </div>
                <div>
                  <span>Missing evidence</span>
                  <p>Executed behavior mapped directly to this confirmed condition.</p>
                </div>
                <div>
                  <span>Generated test</span>
                  <code>
                    tests/test_password_reset_generated.py::test_req_
                    {String(index + 1).padStart(2, '0')}
                  </code>
                </div>
                <div className="full">
                  <span>Exact command</span>
                  <code>python -m pytest -q tests/test_password_reset_generated.py</code>
                </div>
                <div>
                  <span>Fixture data</span>
                  <p>Isolated user, signed tokens, controlled clock.</p>
                </div>
                <div>
                  <span>Security note</span>
                  <p>No outbound network, credentials, or repository write access.</p>
                </div>
              </div>
            </details>
          ))}
        </div>
      </section>
      <section className="permission-block" aria-labelledby="permissions-heading">
        <div>
          <LockKeyhole aria-hidden="true" size={21} />
          <div>
            <h2 id="permissions-heading">Approval requested</h2>
            <p>2 vCPU · 4 GB RAM · 30-minute phase limit · offline execution</p>
          </div>
        </div>
        <code>python -m pytest -q</code>
      </section>
      <ActionBar view="plan">
        <button className="button button-tertiary desktop-only" type="button">
          Edit plan
        </button>
      </ActionBar>
    </>
  );
}

function OperationalBanner({ state }: { state: OperationalState }) {
  if (state === 'system-error') return <SystemErrorBanner />;
  if (state === 'reconnecting') {
    return (
      <div className="banner banner-info" role="status">
        <RefreshCw aria-hidden="true" size={19} />
        <p>
          <strong>Reconnecting…</strong> Last authoritative update 8 seconds ago. The server-side
          job continues.
        </p>
      </div>
    );
  }
  if (state === 'polling') {
    return (
      <div className="banner banner-warning" role="status">
        <Clock3 aria-hidden="true" size={19} />
        <p>
          <strong>Live stream unavailable.</strong> Polling the authoritative run state every 5
          seconds; completed phases are preserved.
        </p>
      </div>
    );
  }
  if (state === 'waiting') {
    return (
      <div className="banner banner-warning" role="status">
        <AlertTriangle aria-hidden="true" size={19} />
        <p>
          <strong>Waiting for input.</strong> Review the generated test that touches clock-sensitive
          behavior before execution continues.
        </p>
      </div>
    );
  }
  if (state === 'cancelled') {
    return (
      <div className="banner banner-neutral" role="status">
        <XCircle aria-hidden="true" size={19} />
        <p>
          <strong>Verification cancelled.</strong> Completed baseline evidence was preserved; no
          remaining requirement was classified.
        </p>
      </div>
    );
  }
  if (state === 'connecting') {
    return (
      <div className="banner banner-info" role="status">
        <Link2 aria-hidden="true" size={19} />
        <p>
          <strong>Connecting to live progress…</strong> The durable run has already been queued.
        </p>
      </div>
    );
  }
  return null;
}

function VerifyLive({ operationalState }: { operationalState: OperationalState }) {
  const phases = [
    [
      'Prepare environment',
      'complete',
      'Offline dependencies restored from the lockfile cache',
      '0:41',
    ],
    ['Inspect code', 'complete', 'Relevant authentication paths mapped', '0:28'],
    ['Run existing tests', 'complete', '14 of 14 tests passed', '0:19'],
    [
      'Generate acceptance tests',
      'current',
      'Creating four requirement-tagged Pytest checks',
      '0:37',
    ],
    ['Verify requirements', 'queued', 'Runs after generated tests are reviewed', '—'],
  ] as const;
  return (
    <>
      <Intro view="verify-live" />
      <OperationalBanner state={operationalState} />
      <div className="live-summary" aria-live="polite">
        <div>
          <span className="connection-label">
            <Circle aria-hidden="true" size={11} fill="currentColor" /> Live
          </span>
          <strong>Phase 4 of 5</strong>
          <small>Elapsed 2:05</small>
        </div>
        <p>You can leave; verification will continue.</p>
      </div>
      <section className="task-section" aria-labelledby="timeline-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Authoritative job state</p>
            <h2 id="timeline-heading">Verification timeline</h2>
          </div>
        </div>
        <ol className="phase-list">
          {phases.map(([name, state, description, time]) => (
            <li className={`phase-${state}`} key={name}>
              {state === 'complete' ? (
                <Check aria-hidden="true" size={17} />
              ) : state === 'current' ? (
                <Circle aria-hidden="true" size={17} />
              ) : (
                <Clock3 aria-hidden="true" size={17} />
              )}
              <span>
                <strong>{name}</strong>
                <small>{description}</small>
              </span>
              <time>{time}</time>
            </li>
          ))}
        </ol>
        <details className="disclosure">
          <summary>
            <Code2 aria-hidden="true" size={17} /> Review generated tests
          </summary>
          <pre aria-label="Generated tests">
            <code>python -m pytest -q tests/test_password_reset_generated.py</code>
          </pre>
        </details>
        <details className="disclosure">
          <summary>
            <FileText aria-hidden="true" size={17} /> View agent activity
          </summary>
          <p className="disclosure-body">
            Repository mapper finished · Test generator running · event 000184
          </p>
        </details>
      </section>
      <ActionBar view="verify-live">
        <button className="button button-danger" type="button">
          Cancel verification
        </button>
      </ActionBar>
    </>
  );
}

function ResultsView() {
  const snapshot = getDemoSnapshot('results');
  const coverage = getCoverageSummary(snapshot.requirements);
  const sorted = [...snapshot.requirements].sort((a, b) =>
    a.status === 'unmet' ? -1 : b.status === 'unmet' ? 1 : 0,
  );
  return (
    <>
      <Intro view="results" />
      <section className="result-hero" aria-labelledby="coverage-heading">
        <div>
          <span>Intent coverage</span>
          <strong id="coverage-heading">{coverage.percentage}%</strong>
          <small>
            {coverage.verified} of {coverage.inScope} in-scope requirements verified
          </small>
        </div>
        <div className="test-metrics">
          <Metric
            label="Existing tests"
            value={`${snapshot.existingTests.passed} / ${snapshot.existingTests.total}`}
            note="No regression found"
          />
          <Metric
            label="Generated tests"
            value={`${snapshot.generatedTests.passed} / ${snapshot.generatedTests.total}`}
            note="2 acceptance failures"
          />
        </div>
      </section>
      <div className="banner banner-error finding-banner">
        <XCircle aria-hidden="true" size={21} />
        <p>
          <strong>Executed evidence contradicts two confirmed conditions.</strong> Review the first
          reproducible finding before choosing whether to repair or report.
        </p>
      </div>
      <section className="task-section" aria-labelledby="results-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Requirement outcomes</p>
            <h2 id="results-heading">Evidence by requirement</h2>
          </div>
          <span className="attention-count">2 need attention</span>
        </div>
        <div className="requirement-stack results-stack">
          {sorted.map((requirement) => (
            <article
              className={`requirement-row result-${requirement.status}`}
              key={requirement.id}
            >
              <div>
                <span className="requirement-id">{requirement.id}</span>
                <h3>{requirement.title}</h3>
                <p>{requirement.evidence}</p>
              </div>
              <StatusChip status={requirement.status} />
            </article>
          ))}
        </div>
      </section>
      <ActionBar view="results">
        <Link className="button button-tertiary" href="/demo/report">
          Continue to partial report
        </Link>
      </ActionBar>
    </>
  );
}

const evidenceTabs = [
  'Why this result',
  'Reproduction',
  'Generated test',
  'Relevant code',
  'Logs',
] as const;

function EvidenceContent({ tab }: { tab: (typeof evidenceTabs)[number] }) {
  if (tab === 'Reproduction') {
    return (
      <ol className="reproduction-list">
        <li>Request a reset link for the fixture account.</li>
        <li>Submit the new password with that link.</li>
        <li>Submit a second password with the same link.</li>
        <li>Observe a second 200 response instead of rejection.</li>
      </ol>
    );
  }
  if (tab === 'Generated test') {
    return (
      <pre aria-label="Generated failing test">
        <code>{`def test_req_03_reset_link_is_single_use(client, reset_link):\n    assert client.post(reset_link, json={"password": "first"}).status_code == 200\n    assert client.post(reset_link, json={"password": "second"}).status_code == 410`}</code>
      </pre>
    );
  }
  if (tab === 'Relevant code') {
    return (
      <pre aria-label="Relevant code">
        <code>{`# app/auth.py:118-131\npayload = verify_reset_token(token)\nuser = users.get(payload["sub"])\nuser.password_hash = hash_password(password)\ndb.commit()\n# No consumed-token record is checked or written.`}</code>
      </pre>
    );
  }
  if (tab === 'Logs') {
    return (
      <pre aria-label="Normalized test logs">
        <code>{`REQ-03 attempt=1 POST /reset/confirm → 200\nREQ-03 attempt=2 POST /reset/confirm → 200\nassertion: expected 410, received 200\nexit_code=1 duration_ms=184`}</code>
      </pre>
    );
  }
  return (
    <div className="evidence-explanation">
      <p className="provenance-label">
        <CheckCircle2 aria-hidden="true" size={15} /> Deterministic runtime evidence
      </p>
      <p>The same signed token produced two successful password updates in the isolated copy.</p>
      <p className="provenance-label model">
        <Info aria-hidden="true" size={15} /> Model explanation
      </p>
      <p>
        Signature and expiration are checked, but no consumed-token identifier is persisted. That
        allows replay until expiration.
      </p>
    </div>
  );
}

function ResolveEvidence() {
  const [activeTab, setActiveTab] = useState<(typeof evidenceTabs)[number]>('Why this result');
  return (
    <>
      <Intro view="resolve-evidence" />
      <div className="expected-actual">
        <div>
          <span>Confirmed requirement · User language</span>
          <h2>Expected behavior</h2>
          <p>After one successful reset, the same link must be rejected permanently.</p>
        </div>
        <div>
          <span>Executed sandbox evidence</span>
          <h2>Actual behavior</h2>
          <p>The same link succeeds repeatedly until its 30-minute signature expires.</p>
        </div>
      </div>
      <section className="task-section evidence-section" aria-labelledby="evidence-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">REQ-03 · app/auth.py:118</p>
            <h2 id="evidence-heading">Evidence and reproduction</h2>
          </div>
          <StatusChip status="unmet" />
        </div>
        <div className="tab-list" role="tablist" aria-label="Requirement evidence">
          {evidenceTabs.map((tab) => (
            <button
              role="tab"
              aria-selected={activeTab === tab}
              className={activeTab === tab ? 'is-active' : ''}
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="tab-panel" role="tabpanel" tabIndex={0} aria-label={activeTab}>
          <EvidenceContent tab={activeTab} />
        </div>
      </section>
      <ActionBar view="resolve-evidence">
        <button className="button button-tertiary" type="button">
          Rerun check
        </button>
        <Link className="button button-tertiary" href="/demo/report">
          Continue to partial report
        </Link>
      </ActionBar>
    </>
  );
}

function ResolveProposal() {
  const [mode, setMode] = useState('patch_and_reverify');
  const modes: ReadonlyArray<readonly [string, string, string]> = [
    ['patch_and_reverify', 'Patch and reverify', 'Recommended · prove the repair and regressions'],
    ['patch_only', 'Patch only', 'Create a downloadable sandbox patch'],
    ['explain_first', 'Explain first', 'Expand the repair rationale before generation'],
    ['verified_pr', 'Verified pull request', 'Available only after 100% reverification'],
  ];
  return (
    <>
      <Intro view="resolve-proposal" />
      <section className="task-section" aria-labelledby="mode-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Repair mode</p>
            <h2 id="mode-heading">Choose the safe outcome</h2>
          </div>
          <span className="step-state">Repository unchanged</span>
        </div>
        <div className="mode-list" role="radiogroup" aria-label="Fix mode">
          {modes.map(([value, label, description]) => (
            <label className={mode === value ? 'is-selected' : ''} key={value}>
              <input
                type="radio"
                name="fix-mode"
                value={value}
                checked={mode === value}
                disabled={value === 'verified_pr'}
                onChange={() => setMode(value)}
              />
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </label>
          ))}
        </div>
      </section>
      <section className="task-section" aria-labelledby="repair-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Related findings</p>
            <h2 id="repair-heading">One persistence repair, two requirements</h2>
          </div>
          <span className="attention-count">REQ-03 + REQ-04</span>
        </div>
        <p className="section-copy">
          Both failures exist because issued reset tokens have no durable identity or lifecycle
          state. The repair adds that state without changing unrelated authentication behavior.
        </p>
        <ol className="repair-steps">
          <li>Add a unique identifier to every reset token.</li>
          <li>Persist issued reset-token state in SQLite.</li>
          <li>Mark the identifier consumed after a successful reset.</li>
          <li>Reject consumed token identifiers.</li>
          <li>Invalidate earlier identifiers when a new link is issued.</li>
        </ol>
        <div className="file-list">
          <span>
            <FileCode2 aria-hidden="true" size={16} /> app/models.py
          </span>
          <span>
            <FileCode2 aria-hidden="true" size={16} /> app/auth.py
          </span>
          <span>
            <FileCode2 aria-hidden="true" size={16} /> tests/test_password_reset_generated.py
          </span>
        </div>
      </section>
      <div className="approval-boundary">
        <ShieldCheck aria-hidden="true" size={22} />
        <div>
          <strong>Explicit sandbox approval</strong>
          <p>
            The agent returns a proposed patch. Deterministic control-plane code applies it only to
            a disposable filesystem overlay. No GitHub credentials enter the sandbox.
          </p>
        </div>
      </div>
      <ActionBar view="resolve-proposal" requiresDesktop>
        <button className="button button-tertiary" type="button">
          Change fix scope
        </button>
        <Link className="button button-tertiary" href="/demo/report">
          Continue to partial report
        </Link>
      </ActionBar>
    </>
  );
}

function ResolvePatch() {
  return (
    <>
      <Intro view="resolve-patch" />
      <div className="banner banner-info">
        <ShieldCheck aria-hidden="true" size={20} />
        <p>
          <strong>Sandbox overlay only.</strong> Base c19e5b2 · patch sha256:71d6e22a4c34 · no Git
          credentials present.
        </p>
      </div>
      <section className="task-section diff-section" aria-labelledby="diff-heading">
        <div className="section-heading sticky-file">
          <div>
            <p className="eyebrow">2 affected files · +47 −3</p>
            <h2 id="diff-heading">app/models.py</h2>
          </div>
          <button className="text-button" type="button">
            <Copy aria-hidden="true" size={15} /> Copy
          </button>
        </div>
        <div className="diff-view" tabIndex={0} aria-label="Side-by-side patch diff">
          <div className="diff-column">
            <div className="diff-header">Before</div>
            <code>
              <span className="line context"> class User(Base):</span>
              <span className="line removed">− password_hash: str</span>
              <span className="line context"> </span>
              <span className="line context"> # No token lifecycle model</span>
            </code>
          </div>
          <div className="diff-column">
            <div className="diff-header">After</div>
            <code>
              <span className="line context"> class User(Base):</span>
              <span className="line added">+ password_hash: str</span>
              <span className="line added">+ </span>
              <span className="line added">+ class PasswordResetToken(Base):</span>
              <span className="line added">+ token_id: str</span>
              <span className="line added">+ consumed_at: datetime | None</span>
            </code>
          </div>
        </div>
        <div className="rationale-grid">
          <div>
            <strong>Database model</strong>
            <p>Persists the token identifier and lifecycle timestamps.</p>
          </div>
          <div>
            <strong>Token creation</strong>
            <p>Records each issued identifier and invalidates earlier active records.</p>
          </div>
          <div>
            <strong>Validation</strong>
            <p>Rejects missing, consumed, expired, or superseded identifiers.</p>
          </div>
          <div>
            <strong>Regression boundary</strong>
            <p>Keeps the existing response and password hashing paths unchanged.</p>
          </div>
        </div>
        <details className="alternate-state">
          <summary>Patch recovery states</summary>
          <p className="disclosure-body">
            Applying preserves the generated proposal. Conflicts identify files and allow
            regeneration. Migration warnings block reverification until explicitly reviewed. Sandbox
            errors preserve the patch artifact for retry or download.
          </p>
        </details>
      </section>
      <ActionBar view="resolve-patch">
        <button className="button button-secondary" type="button">
          <Download aria-hidden="true" size={16} /> Download patch
        </button>
        <button className="button button-danger" type="button">
          Discard sandbox patch
        </button>
      </ActionBar>
    </>
  );
}

function ResolveComplete() {
  const snapshot = getDemoSnapshot('verified');
  return (
    <>
      <Intro view="resolve-complete" />
      <section className="result-hero verified-hero" aria-label="Reverification summary">
        <div>
          <span>Intent coverage</span>
          <strong>100%</strong>
          <small>4 of 4 in-scope requirements verified</small>
        </div>
        <div className="test-metrics">
          <Metric label="Existing tests" value="14 / 14" note="No regression" />
          <Metric label="Generated tests" value="4 / 4" note="All acceptance checks pass" />
        </div>
      </section>
      <div className="before-after">
        <div>
          <span>Before repair</span>
          <strong>50%</strong>
          <small>2 of 4 verified</small>
        </div>
        <ArrowRight aria-hidden="true" size={24} />
        <div>
          <span>After repair</span>
          <strong>100%</strong>
          <small>4 of 4 verified</small>
        </div>
      </div>
      <section className="task-section" aria-labelledby="reverify-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Before and after evidence</p>
            <h2 id="reverify-heading">Every condition now has passing evidence</h2>
          </div>
          <StatusChip status="verified" />
        </div>
        <div className="requirement-stack results-stack">
          {snapshot.requirements.map((requirement) => (
            <article className="requirement-row result-verified" key={requirement.id}>
              <div>
                <span className="requirement-id">{requirement.id}</span>
                <h3>{requirement.title}</h3>
                <p>{requirement.evidence}</p>
              </div>
              <div className="comparison-status">
                <span>
                  {requirement.id === 'REQ-03' || requirement.id === 'REQ-04'
                    ? 'Unmet → Verified'
                    : 'Verified → Verified'}
                </span>
                <StatusChip status="verified" />
              </div>
            </article>
          ))}
        </div>
      </section>
      <details className="alternate-state">
        <summary>Other reverification outcomes</summary>
        <div className="state-key">
          <span>Continued failure · Unmet</span>
          <span>Evidence gap · Inconclusive</span>
          <span>Regression detected · Unmet</span>
          <span>Runner stopped · System error</span>
        </div>
      </details>
      <ActionBar view="resolve-complete">
        <button className="button button-secondary" type="button">
          View final diff
        </button>
        <button className="button button-tertiary" type="button">
          Rerun verification
        </button>
      </ActionBar>
    </>
  );
}

function ReportView() {
  return (
    <>
      <Intro view="report" />
      <SubmissionNotice />
      <div className="report-seal">
        <CheckCircle2 aria-hidden="true" size={28} />
        <div>
          <strong>Verified · 100% intent coverage</strong>
          <span>Immutable report v1 · 4 of 4 requirements · 0 regressions</span>
        </div>
      </div>
      <article className="report-document">
        <section>
          <p className="eyebrow">01 · Original intent</p>
          <h2>Secure password-reset flow</h2>
          <p>
            Add time-limited, single-use reset links; invalidate old links and do not reveal account
            existence.
          </p>
        </section>
        <section>
          <p className="eyebrow">02 · Requirements to verify</p>
          <div className="report-requirements">
            {DEMO_REQUIREMENTS.map((requirement) => (
              <div key={requirement.id}>
                <span>{requirement.id}</span>
                <strong>{requirement.title}</strong>
                <StatusChip status="verified" />
              </div>
            ))}
          </div>
        </section>
        <section>
          <p className="eyebrow">03 · Before and after</p>
          <div className="report-table" role="table" aria-label="Before and after verification">
            <div role="row">
              <strong role="columnheader">Evidence</strong>
              <strong role="columnheader">Before</strong>
              <strong role="columnheader">After</strong>
            </div>
            <div role="row">
              <span role="rowheader">Intent coverage</span>
              <span role="cell">50% · 2/4</span>
              <span role="cell">100% · 4/4</span>
            </div>
            <div role="row">
              <span role="rowheader">Existing tests</span>
              <span role="cell">14/14</span>
              <span role="cell">14/14</span>
            </div>
            <div role="row">
              <span role="rowheader">Generated tests</span>
              <span role="cell">2/4</span>
              <span role="cell">4/4</span>
            </div>
          </div>
        </section>
        <section>
          <p className="eyebrow">04 · Evidence per requirement</p>
          <p>
            Each finding includes the normalized command, exit code, generated-test hash, relevant
            source lines, and retained artifact reference.
          </p>
        </section>
        <section>
          <p className="eyebrow">05 · Final patch</p>
          <p>
            2 files · +47 −3 · sha256:71d6e22a4c34 · based on c19e5b2 · verified overlay 4a6bc91
          </p>
        </section>
        <section className="provenance">
          <p className="eyebrow">Exact provenance</p>
          <dl>
            <div>
              <dt>Repository / branch</dt>
              <dd>jayesh/sample-auth-app · feature/password-reset</dd>
            </div>
            <div>
              <dt>Base / verified SHA</dt>
              <dd className="mono">c19e5b2 · 4a6bc91</dd>
            </div>
            <div>
              <dt>Contract / report</dt>
              <dd>contract v1 · report v1</dd>
            </div>
            <div>
              <dt>Generated-test hash</dt>
              <dd className="mono">sha256:69f18c817df1</dd>
            </div>
            <div>
              <dt>Runner</dt>
              <dd>specproof-python@sha256:aa71… · Python 3.11.13</dd>
            </div>
            <div>
              <dt>Commands</dt>
              <dd className="mono">python -m pytest -q</dd>
            </div>
            <div>
              <dt>Agent models</dt>
              <dd>gpt-5.6-sol · gpt-5.6-terra</dd>
            </div>
            <div>
              <dt>Prompt versions</dt>
              <dd>2026-07-17.v1</dd>
            </div>
            <div>
              <dt>Timestamp</dt>
              <dd>17 Jul 2026, 17:04:12 IST</dd>
            </div>
          </dl>
        </section>
      </article>
      <details className="alternate-state">
        <summary>Partial report variant</summary>
        <div className="banner banner-warning">
          <AlertTriangle aria-hidden="true" size={19} />
          <p>
            <strong>Partial report · 50% coverage.</strong> REQ-03 and REQ-04 remain uncovered.
            Verified pull-request publication is unavailable.
          </p>
        </div>
      </details>
      <ActionBar view="report">
        <button className="button button-secondary" type="button">
          <Download aria-hidden="true" size={16} /> PDF
        </button>
        <button className="button button-secondary" type="button">
          <Download aria-hidden="true" size={16} /> Signed JSON
        </button>
        <button className="button button-tertiary" type="button">
          Approve report
        </button>
      </ActionBar>
    </>
  );
}

function PublishView({ operationalState }: { operationalState: OperationalState }) {
  return (
    <>
      <Intro view="publish" />
      <SubmissionNotice />
      {operationalState === 'drift' ? (
        <div className="banner banner-warning" role="alert">
          <AlertTriangle aria-hidden="true" size={21} />
          <div>
            <strong>Base branch changed to e27b0f4</strong>
            <p>
              The verified patch applies to c19e5b2. SpecProof must reapply it and rerun all checks
              before the PR can carry a verified label.
            </p>
            <button className="button button-secondary" type="button">
              Reapply and reverify
            </button>
          </div>
        </div>
      ) : null}
      {operationalState === 'system-error' ? <SystemErrorBanner /> : null}
      <section className="task-section publish-summary" aria-labelledby="publish-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Publication boundary</p>
            <h2 id="publish-heading">Confirm the exact GitHub write</h2>
          </div>
          <span className="step-state">Idempotency protected</span>
        </div>
        <dl className="publish-list">
          <div>
            <dt>Source repository</dt>
            <dd>jayesh/sample-auth-app</dd>
          </div>
          <div>
            <dt>Base branch</dt>
            <dd>feature/password-reset</dd>
          </div>
          <div>
            <dt>Current base SHA</dt>
            <dd className="mono">c19e5b2 · checked just now</dd>
          </div>
          <div>
            <dt>New branch</dt>
            <dd className="mono">specproof/verify-password-reset</dd>
          </div>
          <div>
            <dt>Pull-request title</dt>
            <dd>Verify password reset requirements</dd>
          </div>
          <div>
            <dt>Verification</dt>
            <dd>100% · 4/4 requirements · 14/14 regression tests</dd>
          </div>
          <div>
            <dt>Attached evidence</dt>
            <dd>Immutable report v1 · PDF + signed JSON</dd>
          </div>
        </dl>
        <div className="permissions-box">
          <FolderGit2 aria-hidden="true" size={21} />
          <div>
            <strong>GitHub App permissions used for this action</strong>
            <p>
              Contents: write on the selected repository · Pull requests: write · Metadata: read.
              The source branch is never pushed directly.
            </p>
          </div>
        </div>
      </section>
      <details className="alternate-state">
        <summary>Publication recovery states</summary>
        <div className="state-key">
          <span>Authorization required or revoked · Reconnect GitHub App</span>
          <span>Creating · Branch and PR progress with safe retry</span>
          <span>Duplicate request · Open the existing PR</span>
          <span>Retryable API failure · Same idempotency key</span>
          <span>Success · Open pull request</span>
        </div>
      </details>
      <ActionBar
        view="publish"
        disabled={operationalState === 'drift' || operationalState === 'system-error'}
      >
        <Link className="button button-tertiary" href="/demo/report">
          Cancel
        </Link>
      </ActionBar>
    </>
  );
}

export function DemoViewContent({
  view,
  operationalState = 'default',
}: {
  view: DemoView;
  operationalState?: OperationalState;
}) {
  switch (view) {
    case 'project-connect':
      return <ProjectConnect />;
    case 'project-pinned':
      return <ProjectPinned />;
    case 'intent-describe':
      return <IntentDescribe />;
    case 'intent-review':
      return <IntentReview />;
    case 'plan':
      return <PlanView />;
    case 'verify-live':
      return <VerifyLive operationalState={operationalState} />;
    case 'results':
      return <ResultsView />;
    case 'resolve-evidence':
      return <ResolveEvidence />;
    case 'resolve-proposal':
      return <ResolveProposal />;
    case 'resolve-patch':
      return <ResolvePatch />;
    case 'resolve-complete':
      return <ResolveComplete />;
    case 'report':
      return <ReportView />;
    case 'publish':
      return <PublishView operationalState={operationalState} />;
    case 'dashboard-new':
    case 'dashboard-resume':
      return null;
  }
}
