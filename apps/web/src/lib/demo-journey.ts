import type { VerificationStage } from './stage-guard';

export type RequirementStatus = 'verified' | 'unmet' | 'inconclusive' | 'not_run' | 'out_of_scope';

export interface DemoRequirement {
  id: string;
  title: string;
  statement: string;
  status: RequirementStatus;
  evidence: string;
  source: 'explicit' | 'inferred';
}

export interface TestCount {
  passed: number;
  total: number;
}

export interface DemoSnapshot {
  id: 'results' | 'verified';
  requirements: DemoRequirement[];
  existingTests: TestCount;
  generatedTests: TestCount;
  regressions: number | null;
}

export type DemoView =
  | 'dashboard-new'
  | 'dashboard-resume'
  | 'project-connect'
  | 'project-pinned'
  | 'intent-describe'
  | 'intent-review'
  | 'plan'
  | 'verify-live'
  | 'results'
  | 'resolve-evidence'
  | 'resolve-proposal'
  | 'resolve-patch'
  | 'resolve-complete'
  | 'report'
  | 'publish';

export const DEMO_VIEWS = [
  'dashboard-new',
  'dashboard-resume',
  'project-connect',
  'project-pinned',
  'intent-describe',
  'intent-review',
  'plan',
  'verify-live',
  'results',
  'resolve-evidence',
  'resolve-proposal',
  'resolve-patch',
  'resolve-complete',
  'report',
  'publish',
] as const satisfies readonly DemoView[];

export function isDemoView(value: string): value is DemoView {
  return (DEMO_VIEWS as readonly string[]).includes(value);
}

export interface StagePresentation {
  stage: VerificationStage | 'dashboard';
  eyebrow: string;
  title: string;
  summary: string;
  primaryAction: string;
  nextView: DemoView;
}

export const DEMO_REQUIREMENTS: readonly DemoRequirement[] = [
  {
    id: 'REQ-01',
    title: 'Request a password reset safely',
    statement:
      'A registered user can request a reset email without revealing whether an account exists.',
    status: 'verified',
    evidence: 'Generated test passed for known and unknown email addresses.',
    source: 'explicit',
  },
  {
    id: 'REQ-02',
    title: 'Expire reset links after 30 minutes',
    statement: 'A reset link is rejected when more than 30 minutes have elapsed.',
    status: 'verified',
    evidence: 'Boundary checks passed at 29:59 and failed at 30:01.',
    source: 'explicit',
  },
  {
    id: 'REQ-03',
    title: 'Use each reset link only once',
    statement: 'A successful password reset permanently consumes the link that authorized it.',
    status: 'unmet',
    evidence: 'The same reset token succeeded twice against the sandbox copy.',
    source: 'explicit',
  },
  {
    id: 'REQ-04',
    title: 'Invalidate earlier reset links',
    statement: 'Issuing a new reset link invalidates all earlier links for that user.',
    status: 'unmet',
    evidence: 'The first link remained valid after a second link was issued.',
    source: 'explicit',
  },
] as const;

const VERIFIED_REQUIREMENTS: readonly DemoRequirement[] = DEMO_REQUIREMENTS.map((requirement) => ({
  ...requirement,
  status: 'verified',
  evidence:
    requirement.status === 'verified'
      ? requirement.evidence
      : requirement.id === 'REQ-03'
        ? 'Consumed token was rejected on the second attempt.'
        : 'Earlier token was rejected after a new token was issued.',
}));

export function getCoverageSummary(requirements: readonly DemoRequirement[]) {
  const inScope = requirements.filter((requirement) => requirement.status !== 'out_of_scope');
  const verified = inScope.filter((requirement) => requirement.status === 'verified').length;

  return {
    verified,
    inScope: inScope.length,
    percentage: inScope.length === 0 ? 0 : Math.round((verified / inScope.length) * 100),
  };
}

export function getDemoSnapshot(id: DemoSnapshot['id']): DemoSnapshot {
  if (id === 'verified') {
    return {
      id,
      requirements: [...VERIFIED_REQUIREMENTS],
      existingTests: { passed: 14, total: 14 },
      generatedTests: { passed: 4, total: 4 },
      regressions: 0,
    };
  }

  return {
    id,
    requirements: [...DEMO_REQUIREMENTS],
    existingTests: { passed: 14, total: 14 },
    generatedTests: { passed: 2, total: 4 },
    regressions: null,
  };
}

const PRESENTATIONS: Record<DemoView, StagePresentation> = {
  'dashboard-new': {
    stage: 'dashboard',
    eyebrow: 'Verification workspace',
    title: 'Prove the code matches the request.',
    summary:
      'Connect a project, confirm what must be true, and verify it with reproducible evidence.',
    primaryAction: 'Start verification',
    nextView: 'project-connect',
  },
  'dashboard-resume': {
    stage: 'dashboard',
    eyebrow: 'Your work',
    title: 'Continue where you left off',
    summary: 'The password-reset run needs your decision before it can move forward.',
    primaryAction: 'Review 2 unmet requirements',
    nextView: 'results',
  },
  'project-connect': {
    stage: 'project',
    eyebrow: 'Stage 1 of 6 · Project',
    title: 'Connect what you want to verify',
    summary: 'Choose one source. SpecProof pins an immutable snapshot before analysis starts.',
    primaryAction: 'Import repository',
    nextView: 'project-pinned',
  },
  'project-pinned': {
    stage: 'project',
    eyebrow: 'Stage 1 of 6 · Project',
    title: 'Repository connected and pinned',
    summary:
      'The verification basis is fixed at commit c19e5b2 and the repository remains unchanged.',
    primaryAction: 'Continue to intent',
    nextView: 'intent-describe',
  },
  'intent-describe': {
    stage: 'intent',
    eyebrow: 'Stage 2 of 6 · Intent',
    title: 'Describe what the feature must prove',
    summary:
      'Start with the original request. Supporting context is optional and remains reviewable.',
    primaryAction: 'Generate requirements',
    nextView: 'intent-review',
  },
  'intent-review': {
    stage: 'intent',
    eyebrow: 'Stage 2 of 6 · Intent',
    title: 'Confirm what the feature must prove',
    summary: 'Resolve the inferred item, then confirm the four conditions that determine coverage.',
    primaryAction: 'Confirm 4 requirements',
    nextView: 'plan',
  },
  plan: {
    stage: 'plan',
    eyebrow: 'Stage 3 of 6 · Plan',
    title: 'Understand and authorize the verification',
    summary: 'Review generated tests, commands, and sandbox boundaries before untrusted code runs.',
    primaryAction: 'Run verification in sandbox',
    nextView: 'verify-live',
  },
  'verify-live': {
    stage: 'verify',
    eyebrow: 'Stage 4 of 6 · Verify',
    title: 'Verification is running',
    summary:
      'This durable job continues if you leave. Reconnection restores authoritative progress.',
    primaryAction: 'Leave and notify me',
    nextView: 'results',
  },
  results: {
    stage: 'verify',
    eyebrow: 'Stage 4 of 6 · Results',
    title: 'Two requirements are unmet',
    summary:
      'Existing tests passed, but two generated acceptance checks reproduced missing behavior.',
    primaryAction: 'Review first unmet requirement',
    nextView: 'resolve-evidence',
  },
  'resolve-evidence': {
    stage: 'resolve',
    eyebrow: 'Stage 5 of 6 · Resolve',
    title: 'Understand why this requirement is unmet',
    summary: 'Executed evidence shows the same reset link can currently be used more than once.',
    primaryAction: 'Generate sandbox fix',
    nextView: 'resolve-proposal',
  },
  'resolve-proposal': {
    stage: 'resolve',
    eyebrow: 'Stage 5 of 6 · Resolve',
    title: 'Review the proposed repair',
    summary: 'One persistence repair can address both related failures without writing to GitHub.',
    primaryAction: 'Apply in sandbox',
    nextView: 'resolve-patch',
  },
  'resolve-patch': {
    stage: 'resolve',
    eyebrow: 'Stage 5 of 6 · Resolve',
    title: 'Patch created in sandbox — repository unchanged',
    summary: 'Inspect every affected file before running the complete verification again.',
    primaryAction: 'Reverify patch',
    nextView: 'resolve-complete',
  },
  'resolve-complete': {
    stage: 'resolve',
    eyebrow: 'Stage 5 of 6 · Resolve',
    title: '4 of 4 requirements verified',
    summary: 'Generated checks now pass and all 14 existing tests remain green.',
    primaryAction: 'View verified report',
    nextView: 'report',
  },
  report: {
    stage: 'report',
    eyebrow: 'Stage 6 of 6 · Report',
    title: 'Verified report',
    summary:
      'This immutable version binds the intent, evidence, patch, and exact execution provenance.',
    primaryAction: 'Create verified pull request',
    nextView: 'publish',
  },
  publish: {
    stage: 'report',
    eyebrow: 'Stage 6 of 6 · Publish',
    title: 'Create a verified pull request',
    summary: 'The base SHA is checked again immediately before a new branch is published.',
    primaryAction: 'Create verified pull request',
    nextView: 'dashboard-resume',
  },
};

export function getStagePresentation(view: DemoView): StagePresentation {
  return PRESENTATIONS[view];
}
