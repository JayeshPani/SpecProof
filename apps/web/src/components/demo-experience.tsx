'use client';

import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  CircleHelp,
  Clock3,
  FileCheck2,
  FolderGit2,
  GitBranch,
  Play,
  Save,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';

import { getStagePresentation, type DemoView } from '@/lib/demo-journey';
import type { VerificationStage } from '@/lib/stage-guard';

import { DemoWorkspaceLabel, SubmissionNotice } from './demo-disclosure';
import { DemoViewContent, type OperationalState } from './demo-view-content';
import { StageRail } from './stage-rail';
import { VerificationBrief } from './verification-brief';

function Wordmark() {
  return (
    <Link className="wordmark" href="/" aria-label="SpecProof dashboard">
      <span aria-hidden="true">SP</span>
      <strong>SpecProof</strong>
    </Link>
  );
}

function GlobalHeader() {
  return (
    <header className="global-header">
      <Wordmark />
      <DemoWorkspaceLabel />
      <nav aria-label="Primary navigation">
        <Link href="/">Dashboard</Link>
        <Link href="/demo/project-connect">Projects</Link>
        <Link href="/demo/report">Reports</Link>
      </nav>
      <div className="global-actions">
        <button type="button" aria-label="Notifications">
          <Bell aria-hidden="true" size={18} />
        </button>
        <button type="button" aria-label="Help">
          <CircleHelp aria-hidden="true" size={18} />
        </button>
        <button type="button" aria-label="Account">
          <UserRound aria-hidden="true" size={18} />
        </button>
      </div>
    </header>
  );
}

function DashboardNew() {
  return (
    <div className="dashboard-page">
      <GlobalHeader />
      <main className="first-use-main" id="main-content">
        <section className="first-use-hero">
          <p className="eyebrow">Verification for AI-generated software</p>
          <h1>Prove the code matches the request.</h1>
          <p>
            Turn the feature you asked for into confirmed requirements, execute those requirements
            in an isolated sandbox, and keep the evidence that proves the result.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/demo/project-connect">
              Start verification <ArrowRight aria-hidden="true" size={18} />
            </Link>
            <Link className="button button-secondary" href="/demo/project-pinned">
              <Play aria-hidden="true" size={17} /> Try the demonstration repository
            </Link>
          </div>
        </section>
        <section className="lifecycle-preview" aria-labelledby="lifecycle-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">One guided path</p>
              <h2 id="lifecycle-heading">You always know what comes next</h2>
            </div>
          </div>
          <ol>
            <li>
              <span>01</span>
              <FolderGit2 aria-hidden="true" size={24} />
              <div>
                <strong>Connect a project</strong>
                <p>Pin the exact branch, commit, and supported runtime.</p>
              </div>
            </li>
            <li>
              <span>02</span>
              <FileCheck2 aria-hidden="true" size={24} />
              <div>
                <strong>Confirm requirements</strong>
                <p>Review every explicit or inferred condition before it affects coverage.</p>
              </div>
            </li>
            <li>
              <span>03</span>
              <ShieldCheck aria-hidden="true" size={24} />
              <div>
                <strong>Verify with evidence</strong>
                <p>Run offline, inspect failures, repair safely, and retain provenance.</p>
              </div>
            </li>
          </ol>
        </section>
        <SubmissionNotice />
        <div className="cloud-boundary">
          <ShieldCheck aria-hidden="true" size={20} />
          <p>
            Source and artifacts are encrypted in transit and at rest. Execution occurs in a
            disposable offline sandbox. Normal verification never writes to your repository; a
            separately confirmed pull request may create a branch.
          </p>
        </div>
        <section className="evidence-lifecycle" aria-labelledby="evidence-lifecycle-heading">
          <div className="evidence-lifecycle-intro">
            <p className="eyebrow">Verification architecture</p>
            <h2 id="evidence-lifecycle-heading">How SpecProof turns intent into evidence</h2>
            <p>
              The public fixture demonstrates a sequential contract that keeps deterministic
              coverage and human decisions visible at every stage.
            </p>
          </div>
          <ol className="evidence-stage-list">
            <li>
              <span>01</span>
              <div>
                <h3>Project</h3>
                <p>Pin GitHub or ZIP input to an immutable commit or source digest.</p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <h3>Intent</h3>
                <p>Confirm every explicit and inferred requirement before it affects coverage.</p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <h3>Plan</h3>
                <p>Review commands, permissions, evidence methods, and execution boundaries.</p>
              </div>
            </li>
            <li>
              <span>04</span>
              <div>
                <h3>Verify</h3>
                <p>Measure deterministic coverage against the confirmed intent contract.</p>
              </div>
            </li>
            <li>
              <span>05</span>
              <div>
                <h3>Resolve</h3>
                <p>Require explicit human approval before sandbox patching and reverification.</p>
              </div>
            </li>
            <li>
              <span>06</span>
              <div>
                <h3>Report</h3>
                <p>Require explicit human approval before publication of retained evidence.</p>
              </div>
            </li>
          </ol>
          <div className="production-target">
            <h3>Live production target</h3>
            <p>
              GitHub/ZIP inputs feed AWS Step Functions Standard, which orchestrates ephemeral
              ECS/Fargate tasks. PostgreSQL/S3 provenance supports KMS-signed reports.
            </p>
            <p>
              These live integrations are the production target and are not executed by the public
              fixture demo.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

const dashboardCards = [
  {
    state: 'Waiting for you',
    title: 'Sample Auth App',
    meta: 'feature/password-reset · 2 unmet requirements · 6 min ago',
    body: 'Verification completed with 50% intent coverage. Runtime evidence is ready for review.',
    action: 'Review 2 unmet requirements',
    href: '/demo/results',
    tone: 'attention',
  },
  {
    state: 'System error',
    title: 'Checkout API',
    meta: 'feature/tax-rounding · current phase preserved · 18 min ago',
    body: 'The runner stopped before requirement evidence settled. No requirement conclusion was reached.',
    action: 'Retry current phase',
    href: '/demo/verify-live?state=system-error',
    tone: 'error',
  },
  {
    state: 'Running',
    title: 'Notification Service',
    meta: 'main · generating acceptance tests · 2 min ago',
    body: 'Existing tests passed 38/38. The durable job continues if you leave.',
    action: 'View live verification',
    href: '/demo/verify-live',
    tone: 'running',
  },
  {
    state: 'Draft',
    title: 'Billing Portal',
    meta: 'release/q3 · Project complete · yesterday',
    body: 'The source is pinned. Describe the feature request to continue.',
    action: 'Continue setup',
    href: '/demo/intent-describe',
    tone: 'neutral',
  },
  {
    state: 'Completed',
    title: 'Profile API',
    meta: 'main · Report v3 · 3 days ago',
    body: 'Verified report · 6 of 6 requirements · no regressions.',
    action: 'View report',
    href: '/demo/report',
    tone: 'verified',
  },
] as const;

const completedJourneyCard = {
  state: 'Completed',
  title: 'Sample Auth App',
  meta: 'feature/password-reset · Report v1 · just now',
  body: 'Original coverage 50% · Current coverage 100%',
  action: 'View verified report',
  href: '/demo/report',
  tone: 'verified',
} as const;

function DashboardResume({ completedJourney = false }: { completedJourney?: boolean }) {
  const cards = completedJourney
    ? [...dashboardCards.slice(1, 4), completedJourneyCard, ...dashboardCards.slice(4)]
    : dashboardCards;

  return (
    <div className="dashboard-page">
      <GlobalHeader />
      <main className="returning-main" id="main-content">
        <header className="dashboard-title-row">
          <div>
            <p className="eyebrow">Your verification work</p>
            <h1>Continue where you left off</h1>
            <p>Items that need a decision or recovery appear first.</p>
          </div>
          <Link className="button button-secondary" href="/demo/project-connect">
            Start new verification
          </Link>
        </header>
        <section className="run-list" aria-label="Verification runs">
          {cards.map((card) => (
            <article className={`run-card tone-${card.tone}`} key={card.title}>
              <div className="run-card-state">
                {card.tone === 'error' ? (
                  <AlertTriangle aria-hidden="true" size={17} />
                ) : card.tone === 'verified' ? (
                  <CheckCircle2 aria-hidden="true" size={17} />
                ) : card.tone === 'attention' ? (
                  <XCircle aria-hidden="true" size={17} />
                ) : (
                  <Clock3 aria-hidden="true" size={17} />
                )}
                {card.state}
              </div>
              <div className="run-card-copy">
                <h2>{card.title}</h2>
                <p className="run-meta">{card.meta}</p>
                <p>{card.body}</p>
              </div>
              <Link
                className={
                  card.tone === 'attention' ? 'button button-primary' : 'button button-secondary'
                }
                href={card.href}
              >
                {card.action}
                <ArrowRight aria-hidden="true" size={16} />
              </Link>
            </article>
          ))}
        </section>
        <section className="dashboard-analytics" aria-label="Verification summary">
          <div>
            <span>Verified reports</span>
            <strong>12</strong>
          </div>
          <div>
            <span>Conditions proven</span>
            <strong>47 / 51</strong>
          </div>
          <div>
            <span>Repairs reverified</span>
            <strong>8</strong>
          </div>
        </section>
      </main>
    </div>
  );
}

function RunHeader({ view }: { view: DemoView }) {
  return (
    <header className="run-header">
      <Wordmark />
      <DemoWorkspaceLabel />
      <div className="run-basis" aria-label="Verification basis">
        <span className="project-name">Sample Auth App</span>
        <span className="repo-name">jayesh/sample-auth-app</span>
        <span>
          <GitBranch aria-hidden="true" size={14} /> feature/password-reset
        </span>
        <code>c19e5b2</code>
        <span>Run v2</span>
      </div>
      <div className="run-actions">
        <span className="autosave">
          <CheckCircle2 aria-hidden="true" size={15} /> Saved
        </span>
        <Link className="save-exit" href="/demo/dashboard-resume">
          <Save aria-hidden="true" size={16} /> Save &amp; exit
        </Link>
      </div>
      <div className="mobile-run-title">
        <span>{getStagePresentation(view).eyebrow}</span>
        <strong>Sample Auth App · c19e5b2</strong>
      </div>
    </header>
  );
}

export function DemoExperience({
  view,
  operationalState = 'default',
}: {
  view: DemoView;
  operationalState?: OperationalState;
}) {
  if (view === 'dashboard-new') return <DashboardNew />;
  if (view === 'dashboard-resume') {
    return <DashboardResume completedJourney={operationalState === 'completed'} />;
  }

  const current = getStagePresentation(view).stage as VerificationStage;

  return (
    <div className="run-page">
      <RunHeader view={view} />
      <div className="run-grid">
        <StageRail current={current} view={view} />
        <main className="run-main" id="main-content">
          <DemoViewContent view={view} operationalState={operationalState} />
        </main>
        <VerificationBrief view={view} />
      </div>
    </div>
  );
}
