import { describe, expect, it } from 'vitest';

import {
  DependencyPreparationPermissionsSchema,
  ExecutionPermissionsSchema,
  FixAttemptSchema,
  IntentContractSchema,
  ReportSchema,
  RequirementResultSchema,
  RunEventSchema,
  VerificationPlanSchema,
  VerificationStageSchema,
  verificationStages,
  type ArtifactReference,
} from '../src/index.js';

const hash = 'a'.repeat(64);

describe('shared schemas', () => {
  it('accepts only the six canonical stages', () => {
    expect(verificationStages).toEqual([
      'project',
      'intent',
      'plan',
      'verify',
      'resolve',
      'report',
    ]);
    expect(VerificationStageSchema.parse('resolve')).toBe('resolve');
    expect(VerificationStageSchema.safeParse('results').success).toBe(false);
  });

  it('requires deterministic executed evidence for a verified result', () => {
    expect(
      RequirementResultSchema.safeParse({
        requirementId: 'r1',
        status: 'verified',
        summary: 'A model inferred this outcome.',
        evidence: [evidence('model_explanation', 'model-only')],
      }).success,
    ).toBe(false);

    expect(
      RequirementResultSchema.safeParse({
        requirementId: 'r1',
        status: 'verified',
        summary: 'The generated test executed successfully.',
        evidence: [{ ...evidence('generated_test', 'executed-test'), executed: true }],
      }).success,
    ).toBe(true);
  });

  it('separates dependency network access from offline execution', () => {
    expect(
      DependencyPreparationPermissionsSchema.safeParse({
        outboundNetwork: 'dependency_mirror',
        repositoryWrite: false,
        allowedRegistries: ['npm', 'pypi'],
      }).success,
    ).toBe(true);
    expect(
      ExecutionPermissionsSchema.safeParse({
        outboundNetwork: 'dependency_mirror',
        repositoryWrite: false,
        maxCpu: 2,
        maxMemoryMb: 4096,
        maxPhaseSeconds: 1800,
      }).success,
    ).toBe(false);
  });

  it('rejects every pending or unconfirmed requirement in a confirmed contract', () => {
    const contract = {
      ...metadata('contract-1', 'intent_contract'),
      sourceSnapshotId: 'source-1',
      originalIntent: 'Reset links must be single use.',
      requirements: [
        {
          id: 'r1',
          statement: 'Existing sessions are revoked.',
          origin: 'explicit',
          decision: 'pending',
          confirmed: false,
          inScope: true,
          optional: false,
        },
      ],
      confirmedAt: '2026-07-17T10:00:00.000Z',
    } as const;

    expect(IntentContractSchema.safeParse(contract).success).toBe(false);
    expect(
      IntentContractSchema.safeParse({
        ...contract,
        requirements: [{ ...contract.requirements[0], decision: 'accepted' }],
      }).success,
    ).toBe(false);
  });

  it('requires blocker-free timestamped approval for an approved plan', () => {
    const approvedPlan = verificationPlan({
      blockers: [],
      approvedAt: '2026-07-17T10:00:00.000Z',
    });
    expect(VerificationPlanSchema.safeParse(approvedPlan).success).toBe(true);
    expect(
      VerificationPlanSchema.safeParse({
        ...approvedPlan,
        blockers: [blocker()],
      }).success,
    ).toBe(false);
    expect(
      VerificationPlanSchema.safeParse({
        ...approvedPlan,
        approvedAt: null,
      }).success,
    ).toBe(false);
  });

  it('requires sandbox approval before a fix can be applied or succeed', () => {
    const applied = fixAttempt({
      status: 'applied',
      sandboxApprovedAt: '2026-07-17T10:00:00.000Z',
    });
    expect(FixAttemptSchema.safeParse(applied).success).toBe(true);
    expect(
      FixAttemptSchema.safeParse({
        ...applied,
        status: 'applying',
        sandboxApprovedAt: null,
      }).success,
    ).toBe(false);
    expect(
      FixAttemptSchema.safeParse({
        ...applied,
        status: 'succeeded',
        sandboxApprovedAt: null,
      }).success,
    ).toBe(false);
  });

  it('validates resumable monotonic run events', () => {
    const event = RunEventSchema.parse({
      id: 42,
      runId: 'run-1',
      phase: 'generated_tests',
      status: 'running',
      requirementId: 'requirement-2',
      safeMessage: 'Generated acceptance tests are running.',
      timestamp: '2026-07-17T10:00:00.000Z',
      artifactReference: artifact('evidence', 'event-evidence'),
    });

    expect(event.id).toBe(42);
    expect(RunEventSchema.safeParse({ ...event, id: 0 }).success).toBe(false);
  });

  it('rejects a verified label without full coverage', () => {
    const result = ReportSchema.safeParse({
      ...metadata('report-1', 'report'),
      runId: 'run-1',
      kind: 'verified',
      approvalStatus: 'draft',
      confirmedInScopeRequirementIds: ['r1', 'r2', 'r3', 'r4'],
      coverage: {
        verified: 2,
        totalInScope: 4,
        uncovered: 2,
        percentage: 50,
        isFullyCovered: false,
      },
      regressionsPassed: true,
      requirementResults: [
        verifiedResult('r1'),
        verifiedResult('r2'),
        { requirementId: 'r3', status: 'unmet', summary: 'Failed.', evidence: [] },
        { requirementId: 'r4', status: 'inconclusive', summary: 'Unknown.', evidence: [] },
      ],
      html: artifact('report_html', 'html'),
      pdf: artifact('report_pdf', 'pdf'),
      signedJson: artifact('report_json', 'json'),
      approvedAt: null,
    });

    expect(result.success).toBe(false);
  });

  it('rejects verified coverage counts without matching deterministic requirement results', () => {
    const report = {
      ...metadata('report-2', 'report'),
      runId: 'run-2',
      kind: 'verified',
      approvalStatus: 'approved',
      confirmedInScopeRequirementIds: ['r1', 'r2', 'r3', 'r4'],
      coverage: {
        verified: 4,
        totalInScope: 4,
        uncovered: 0,
        percentage: 100,
        isFullyCovered: true,
      },
      regressionsPassed: true,
      requirementResults: [],
      html: artifact('report_html', 'html'),
      pdf: artifact('report_pdf', 'pdf'),
      signedJson: artifact('report_json', 'json'),
      approvedAt: '2026-07-17T10:00:00.000Z',
    } as const;

    expect(ReportSchema.safeParse(report).success).toBe(false);
    expect(
      ReportSchema.safeParse({
        ...report,
        requirementResults: [
          verifiedResult('r1'),
          verifiedResult('r2'),
          verifiedResult('r3'),
          verifiedResult('unexpected-r5'),
        ],
      }).success,
    ).toBe(false);
    expect(
      ReportSchema.safeParse({
        ...report,
        requirementResults: ['r1', 'r2', 'r3', 'r4'].map(verifiedResult),
      }).success,
    ).toBe(true);
  });
});

function artifact(kind: ArtifactReference['kind'], artifactId: string): ArtifactReference {
  return {
    artifactId,
    kind,
    bucket: 'specproof-artifacts',
    key: `runs/run-1/${artifactId}`,
    sha256: hash,
    sizeBytes: 100,
    mediaType: 'application/octet-stream',
  };
}

function evidence(
  kind: 'runtime' | 'existing_test' | 'generated_test' | 'model_explanation' | 'user_context',
  id: string,
) {
  return {
    id,
    kind,
    artifact: artifact('evidence', id),
    summary: `Evidence ${id}`,
    executed: false,
  } as const;
}

function verifiedResult(requirementId: string) {
  return {
    requirementId,
    status: 'verified',
    summary: `${requirementId} passed an executed acceptance test.`,
    evidence: [
      {
        ...evidence('generated_test', `evidence-${requirementId}`),
        executed: true,
      },
    ],
  } as const;
}

function blocker() {
  return {
    id: 'blocker-1',
    code: 'unsupported_dependency',
    message: 'An unsupported dependency was detected.',
    preservedWork: 'Repository import and intent contract were preserved.',
    recommendedAction: 'Pin a supported dependency.',
    alternatives: ['Switch source'],
  } as const;
}

function verificationPlan(overrides: Record<string, unknown>) {
  return {
    ...metadata('plan-1', 'verification_plan'),
    sourceSnapshotId: 'source-1',
    intentContractId: 'contract-1',
    status: 'approved',
    requirementPlans: [
      {
        requirementId: 'r1',
        relevantFiles: ['app/auth.py'],
        existingEvidence: [],
        missingEvidence: ['single-use acceptance test'],
        generatedTestIds: ['test-1'],
        commandIds: ['command-1'],
        securityNotes: [],
      },
    ],
    commands: [
      {
        id: 'command-1',
        executable: 'pytest',
        args: ['-q'],
        workingDirectory: '.',
        environmentKeys: [],
        timeoutSeconds: 1800,
      },
    ],
    warnings: [],
    blockers: [],
    dependencyPreparationPermissions: {
      outboundNetwork: 'dependency_mirror',
      repositoryWrite: false,
      allowedRegistries: ['pypi'],
    },
    executionPermissions: {
      outboundNetwork: 'none',
      repositoryWrite: false,
      maxCpu: 2,
      maxMemoryMb: 4096,
      maxPhaseSeconds: 1800,
    },
    approvedAt: '2026-07-17T10:00:00.000Z',
    ...overrides,
  };
}

function fixAttempt(overrides: Record<string, unknown>) {
  return {
    ...metadata('fix-1', 'fix_attempt'),
    runId: 'run-1',
    mode: 'patch_and_reverify',
    status: 'draft',
    requirementIds: ['r1'],
    affectedFiles: ['app/auth.py'],
    baseSourceHash: hash,
    patchHash: hash,
    patchArtifact: artifact('patch', 'patch-1'),
    sandboxApprovedAt: null,
    reverifiedRunId: null,
    ...overrides,
  };
}

function metadata(
  id: string,
  artifactType: 'report' | 'intent_contract' | 'verification_plan' | 'fix_attempt',
) {
  return {
    id,
    artifactType,
    projectId: 'project-1',
    version: 1,
    createdAt: '2026-07-17T10:00:00.000Z',
    createdByUserId: 'user-1',
    supersedesArtifactId: null,
    contentHash: hash,
    provenanceId: 'provenance-1',
  } as const;
}
