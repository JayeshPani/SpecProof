import type { ArtifactKind, VerificationStage, WorkflowStatus } from './enums.js';
import type { CoverageSummary } from './schemas.js';

export interface VerificationTransitionState {
  readonly status: WorkflowStatus;
  readonly coverage: CoverageSummary;
  readonly regressionChecksPassed: boolean;
}

export interface StageTransitionInput {
  readonly currentStage: VerificationStage;
  readonly currentStageComplete: boolean;
  readonly verification?: VerificationTransitionState;
  readonly continueToPartialReport?: boolean;
}

export type StageTransitionResult =
  | {
      readonly allowed: true;
      readonly from: VerificationStage;
      readonly to: VerificationStage;
      readonly skippedStages: readonly VerificationStage[];
      readonly reason: string;
    }
  | {
      readonly allowed: false;
      readonly from: VerificationStage;
      readonly skippedStages: readonly VerificationStage[];
      readonly reason: string;
    };

const nextLinearStage: Readonly<Partial<Record<VerificationStage, VerificationStage>>> = {
  project: 'intent',
  intent: 'plan',
  plan: 'verify',
  resolve: 'report',
};

const terminalRunStatuses: ReadonlySet<WorkflowStatus> = new Set([
  'succeeded',
  'failed',
  'cancelled',
]);

/**
 * Resolves only the next legal stage. Operational failures skip Resolve so an
 * infrastructure failure can never be presented as an unmet requirement.
 */
export function resolveStageTransition(input: StageTransitionInput): StageTransitionResult {
  if (input.currentStage === 'report') {
    return denied(input.currentStage, 'Report is the terminal stage');
  }

  if (input.currentStage === 'verify') {
    const verification = input.verification;
    if (!verification || !terminalRunStatuses.has(verification.status)) {
      return denied('verify', 'Verification must reach a terminal status before advancing');
    }

    if (verification.status === 'failed' || verification.status === 'cancelled') {
      return allowed(
        'verify',
        'report',
        ['resolve'],
        'Operational failures and cancellations produce a non-verified report without entering Resolve',
      );
    }

    const hasFullCoverage =
      verification.coverage.totalInScope > 0 &&
      verification.coverage.verified === verification.coverage.totalInScope &&
      verification.coverage.uncovered === 0;

    if (hasFullCoverage && verification.regressionChecksPassed) {
      return allowed(
        'verify',
        'report',
        ['resolve'],
        'All in-scope requirements are verified and regression checks passed',
      );
    }

    return allowed(
      'verify',
      'resolve',
      [],
      'Completed verification has uncovered requirements or a regression that needs attention',
    );
  }

  if (input.currentStage === 'resolve') {
    if (!input.currentStageComplete && input.continueToPartialReport !== true) {
      return denied(
        'resolve',
        'Resolve must complete or the user must explicitly continue to a partial report',
      );
    }
    return allowed(
      'resolve',
      'report',
      [],
      input.continueToPartialReport === true
        ? 'The user explicitly chose to continue to a partial report'
        : 'Resolution is complete',
    );
  }

  if (!input.currentStageComplete) {
    return denied(input.currentStage, 'The current stage prerequisites are not complete');
  }

  const next = nextLinearStage[input.currentStage];
  if (!next) {
    return denied(input.currentStage, 'No legal next stage exists');
  }
  return allowed(input.currentStage, next, [], 'The current stage is complete');
}

function allowed(
  from: VerificationStage,
  to: VerificationStage,
  skippedStages: readonly VerificationStage[],
  reason: string,
): StageTransitionResult {
  return { allowed: true, from, to, skippedStages, reason };
}

function denied(from: VerificationStage, reason: string): StageTransitionResult {
  return { allowed: false, from, skippedStages: [], reason };
}

const downstreamArtifacts: Readonly<Record<ArtifactKind, readonly ArtifactKind[]>> = {
  source_snapshot: [
    'intent_contract',
    'verification_plan',
    'generated_test_set',
    'run',
    'fix_attempt',
    'report',
    'publication',
  ],
  intent_contract: [
    'verification_plan',
    'generated_test_set',
    'run',
    'fix_attempt',
    'report',
    'publication',
  ],
  verification_plan: ['generated_test_set', 'run', 'fix_attempt', 'report', 'publication'],
  generated_test_set: ['run', 'fix_attempt', 'report', 'publication'],
  run: ['fix_attempt', 'report', 'publication'],
  fix_attempt: ['report', 'publication'],
  report: ['publication'],
  publication: [],
};

const requiredPredecessors: Readonly<Record<ArtifactKind, readonly ArtifactKind[]>> = {
  source_snapshot: [],
  intent_contract: ['source_snapshot'],
  verification_plan: ['source_snapshot', 'intent_contract'],
  generated_test_set: ['source_snapshot', 'intent_contract', 'verification_plan'],
  run: ['source_snapshot', 'intent_contract', 'verification_plan', 'generated_test_set'],
  fix_attempt: ['run'],
  report: ['run'],
  publication: ['report'],
};

export function getInvalidatedArtifactKinds(
  changedArtifact: ArtifactKind,
): readonly ArtifactKind[] {
  return [...downstreamArtifacts[changedArtifact]];
}

export function getRequiredPredecessorKinds(artifact: ArtifactKind): readonly ArtifactKind[] {
  return [...requiredPredecessors[artifact]];
}

export function assertRequiredPredecessors(
  artifact: ArtifactKind,
  presentArtifacts: readonly ArtifactKind[],
): void {
  const present = new Set(presentArtifacts);
  const missing = requiredPredecessors[artifact].filter((predecessor) => !present.has(predecessor));
  if (missing.length > 0) {
    throw new Error(`${artifact} is missing required predecessors: ${missing.join(', ')}`);
  }
}

export class VersionConflictError extends Error {
  readonly actualVersion: number;
  readonly expectedVersion: number;

  constructor(actualVersion: number, expectedVersion: number) {
    super(`Expected version ${expectedVersion}, but found version ${actualVersion}`);
    this.name = 'VersionConflictError';
    this.actualVersion = actualVersion;
    this.expectedVersion = expectedVersion;
  }
}

export function assertExpectedVersion(actualVersion: number, expectedVersion: number): void {
  assertNonNegativeInteger(actualVersion, 'actualVersion');
  assertNonNegativeInteger(expectedVersion, 'expectedVersion');
  if (actualVersion !== expectedVersion) {
    throw new VersionConflictError(actualVersion, expectedVersion);
  }
}

export interface VersionLineage {
  readonly version: number;
  readonly supersedesArtifactId: string | null;
}

export function validateVersionLineage(lineage: VersionLineage): void {
  if (!Number.isInteger(lineage.version) || lineage.version < 1) {
    throw new RangeError('version must be a positive integer');
  }
  if (lineage.version === 1 && lineage.supersedesArtifactId !== null) {
    throw new Error('Version 1 cannot supersede another artifact');
  }
  if (lineage.version > 1 && lineage.supersedesArtifactId === null) {
    throw new Error('A later version must reference the artifact it supersedes');
  }
}

function assertNonNegativeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}

export const editableUpstreamStages = ['project', 'intent', 'plan'] as const;
export type EditableUpstreamStage = (typeof editableUpstreamStages)[number];

const artifactForEditableStage: Readonly<Record<EditableUpstreamStage, ArtifactKind>> = {
  project: 'source_snapshot',
  intent: 'intent_contract',
  plan: 'verification_plan',
};

export interface VersionForkPlan {
  readonly stage: EditableUpstreamStage;
  readonly changedArtifact: ArtifactKind;
  readonly currentVersion: number;
  readonly expectedVersion: number;
  readonly nextVersion: number;
  readonly supersedesArtifactId: string;
  readonly invalidatedArtifacts: readonly ArtifactKind[];
  readonly preservesPriorEvidence: true;
}

export interface VersionForkRequest {
  readonly stage: EditableUpstreamStage;
  readonly currentVersion: number;
  readonly expectedVersion: number;
  readonly predecessorArtifactId: string;
}

/** Plans a non-destructive edit of a completed upstream stage. */
export function planVersionFork(request: VersionForkRequest): VersionForkPlan {
  if (!Number.isInteger(request.currentVersion) || request.currentVersion < 1) {
    throw new RangeError('currentVersion must be a positive integer');
  }
  assertExpectedVersion(request.currentVersion, request.expectedVersion);
  if (request.predecessorArtifactId.trim().length === 0) {
    throw new Error('predecessorArtifactId is required');
  }

  const changedArtifact = artifactForEditableStage[request.stage];
  return {
    stage: request.stage,
    changedArtifact,
    currentVersion: request.currentVersion,
    expectedVersion: request.expectedVersion,
    nextVersion: request.currentVersion + 1,
    supersedesArtifactId: request.predecessorArtifactId,
    invalidatedArtifacts: getInvalidatedArtifactKinds(changedArtifact),
    preservesPriorEvidence: true,
  };
}
