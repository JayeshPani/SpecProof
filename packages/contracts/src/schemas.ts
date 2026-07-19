import { z } from 'zod';

import {
  ApprovalStatusSchema,
  EvidenceKindSchema,
  FixAttemptStatusSchema,
  FixModeSchema,
  PlanStatusSchema,
  PublicationStatusSchema,
  ReportKindSchema,
  RequirementDecisionSchema,
  RequirementOriginSchema,
  RequirementStatusSchema,
  SourceKindSchema,
  VerificationStageSchema,
  WorkflowStatusSchema,
} from './enums.js';

export const EntityIdSchema = z.string().trim().min(1).max(200);
export type EntityId = z.infer<typeof EntityIdSchema>;

export const IsoTimestampSchema = z.iso.datetime({ offset: true });
export type IsoTimestamp = z.infer<typeof IsoTimestampSchema>;

export const Sha256Schema = z.string().regex(/^[0-9a-f]{64}$/i, 'Expected a SHA-256 digest');
export type Sha256 = z.infer<typeof Sha256Schema>;

export const GitCommitShaSchema = z
  .string()
  .regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i, 'Expected a full Git SHA-1 or SHA-256');
export type GitCommitSha = z.infer<typeof GitCommitShaSchema>;

export const artifactBlobKinds = [
  'source',
  'dependency_bundle',
  'log',
  'test',
  'evidence',
  'patch',
  'report_html',
  'report_pdf',
  'report_json',
  'sandbox_snapshot',
] as const;
export const ArtifactBlobKindSchema = z.enum(artifactBlobKinds);
export type ArtifactBlobKind = z.infer<typeof ArtifactBlobKindSchema>;

export const ArtifactReferenceSchema = z
  .object({
    artifactId: EntityIdSchema,
    kind: ArtifactBlobKindSchema,
    bucket: z.string().trim().min(1).max(255),
    key: z.string().trim().min(1).max(1_024),
    sha256: Sha256Schema,
    sizeBytes: z.number().int().nonnegative(),
    mediaType: z.string().trim().min(1).max(255),
  })
  .strict();
export type ArtifactReference = z.infer<typeof ArtifactReferenceSchema>;

export const VersionedArtifactMetadataSchema = z
  .object({
    id: EntityIdSchema,
    projectId: EntityIdSchema,
    version: z.number().int().positive(),
    createdAt: IsoTimestampSchema,
    createdByUserId: EntityIdSchema,
    supersedesArtifactId: EntityIdSchema.nullable(),
    contentHash: Sha256Schema,
    provenanceId: EntityIdSchema,
  })
  .strict()
  .superRefine((metadata, context) => {
    if (metadata.version === 1 && metadata.supersedesArtifactId !== null) {
      context.addIssue({
        code: 'custom',
        path: ['supersedesArtifactId'],
        message: 'Version 1 cannot supersede another artifact',
      });
    }
    if (metadata.version > 1 && metadata.supersedesArtifactId === null) {
      context.addIssue({
        code: 'custom',
        path: ['supersedesArtifactId'],
        message: 'A later version must reference the artifact it supersedes',
      });
    }
  });
export type VersionedArtifactMetadata = z.infer<typeof VersionedArtifactMetadataSchema>;

export const RequirementDefinitionSchema = z
  .object({
    id: EntityIdSchema,
    statement: z.string().trim().min(1).max(10_000),
    origin: RequirementOriginSchema,
    decision: RequirementDecisionSchema,
    confirmed: z.boolean(),
    inScope: z.boolean(),
    optional: z.boolean(),
    verificationMethod: z.string().trim().min(1).max(4_000).optional(),
  })
  .strict()
  .superRefine((requirement, context) => {
    if (requirement.decision === 'pending' && requirement.confirmed) {
      context.addIssue({
        code: 'custom',
        path: ['confirmed'],
        message: 'A pending requirement cannot be confirmed',
      });
    }

    if (requirement.decision === 'removed' && requirement.inScope) {
      context.addIssue({
        code: 'custom',
        path: ['inScope'],
        message: 'A removed requirement cannot remain in scope',
      });
    }
  });
export type RequirementDefinition = z.infer<typeof RequirementDefinitionSchema>;

export const EvidenceReferenceSchema = z
  .object({
    id: EntityIdSchema,
    kind: EvidenceKindSchema,
    artifact: ArtifactReferenceSchema,
    summary: z.string().trim().min(1).max(2_000),
    executed: z.boolean(),
    file: z.string().trim().min(1).max(1_024).optional(),
    line: z.number().int().positive().optional(),
  })
  .strict();
export type EvidenceReference = z.infer<typeof EvidenceReferenceSchema>;

export const RequirementResultSchema = z
  .object({
    requirementId: EntityIdSchema,
    status: RequirementStatusSchema,
    summary: z.string().trim().min(1).max(4_000),
    evidence: z.array(EvidenceReferenceSchema),
  })
  .strict()
  .superRefine((result, context) => {
    const deterministicKinds = new Set(['runtime', 'existing_test', 'generated_test']);
    const hasExecutedDeterministicEvidence = result.evidence.some(
      (item) => item.executed && deterministicKinds.has(item.kind),
    );

    if (result.status === 'verified' && !hasExecutedDeterministicEvidence) {
      context.addIssue({
        code: 'custom',
        path: ['evidence'],
        message: 'A verified result requires deterministic executed evidence',
      });
    }
  });
export type RequirementResult = z.infer<typeof RequirementResultSchema>;

export const CoverageConditionSchema = z
  .object({
    requirementId: EntityIdSchema,
    confirmed: z.boolean(),
    inScope: z.boolean(),
    status: RequirementStatusSchema,
  })
  .strict()
  .superRefine((condition, context) => {
    if (condition.inScope && condition.status === 'out_of_scope') {
      context.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'An in-scope requirement cannot have out-of-scope status',
      });
    }
  });
export type CoverageCondition = z.infer<typeof CoverageConditionSchema>;

export const CoverageSummarySchema = z
  .object({
    verified: z.number().int().nonnegative(),
    totalInScope: z.number().int().nonnegative(),
    uncovered: z.number().int().nonnegative(),
    percentage: z.number().min(0).max(100).nullable(),
    isFullyCovered: z.boolean(),
  })
  .strict()
  .superRefine((coverage, context) => {
    const expectedUncovered = coverage.totalInScope - coverage.verified;
    const expectedPercentage =
      coverage.totalInScope === 0 ? null : (coverage.verified / coverage.totalInScope) * 100;
    const expectedFullyCovered =
      coverage.totalInScope > 0 && coverage.verified === coverage.totalInScope;

    if (coverage.verified > coverage.totalInScope || coverage.uncovered !== expectedUncovered) {
      context.addIssue({
        code: 'custom',
        message: 'Verified and uncovered counts must equal the in-scope total',
      });
    }
    if (coverage.percentage !== expectedPercentage) {
      context.addIssue({
        code: 'custom',
        path: ['percentage'],
        message: 'Coverage percentage must be derived from verified and total counts',
      });
    }
    if (coverage.isFullyCovered !== expectedFullyCovered) {
      context.addIssue({
        code: 'custom',
        path: ['isFullyCovered'],
        message: 'Full coverage must be derived from verified and total counts',
      });
    }
  });
export type CoverageSummary = z.infer<typeof CoverageSummarySchema>;

export const SourceDescriptorSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal(SourceKindSchema.enum.github),
      repository: z.string().trim().min(3).max(255),
      branch: z.string().trim().min(1).max(255),
      commitSha: GitCommitShaSchema,
      bundle: ArtifactReferenceSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal(SourceKindSchema.enum.zip),
      fileName: z.string().trim().min(1).max(255),
      zipDigest: Sha256Schema,
      bundle: ArtifactReferenceSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal(SourceKindSchema.enum.demo),
      demoId: EntityIdSchema,
      repository: z.string().trim().min(3).max(255),
      branch: z.string().trim().min(1).max(255),
      commitSha: GitCommitShaSchema,
      bundle: ArtifactReferenceSchema,
    })
    .strict(),
]);
export type SourceDescriptor = z.infer<typeof SourceDescriptorSchema>;

export const SourceSnapshotSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('source_snapshot'),
  source: SourceDescriptorSchema,
  snapshotDigest: Sha256Schema,
  importedAt: IsoTimestampSchema,
}).strict();
export type SourceSnapshot = z.infer<typeof SourceSnapshotSchema>;

export const IntentContractSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('intent_contract'),
  sourceSnapshotId: EntityIdSchema,
  originalIntent: z.string().trim().min(1).max(50_000),
  requirements: z.array(RequirementDefinitionSchema).min(1),
  confirmedAt: IsoTimestampSchema.nullable(),
})
  .strict()
  .superRefine((contract, context) => {
    if (
      contract.confirmedAt !== null &&
      contract.requirements.some(
        (requirement) => requirement.decision === 'pending' || !requirement.confirmed,
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['requirements'],
        message: 'A confirmed contract cannot retain a pending or unconfirmed requirement',
      });
    }
  });
export type IntentContract = z.infer<typeof IntentContractSchema>;

export const CommandSpecSchema = z
  .object({
    id: EntityIdSchema,
    executable: z.string().trim().min(1).max(255),
    args: z.array(z.string().max(4_096)),
    workingDirectory: z.string().trim().min(1).max(1_024),
    environmentKeys: z.array(z.string().trim().min(1).max(255)),
    timeoutSeconds: z.number().int().positive().max(1_800),
  })
  .strict();
export type CommandSpec = z.infer<typeof CommandSpecSchema>;

export const PlanWarningSchema = z
  .object({
    id: EntityIdSchema,
    code: z.string().trim().min(1).max(100),
    message: z.string().trim().min(1).max(4_000),
    requirementId: EntityIdSchema.optional(),
  })
  .strict();
export type PlanWarning = z.infer<typeof PlanWarningSchema>;

export const PlanBlockerSchema = z
  .object({
    id: EntityIdSchema,
    code: z.string().trim().min(1).max(100),
    message: z.string().trim().min(1).max(4_000),
    preservedWork: z.string().trim().min(1).max(4_000),
    recommendedAction: z.string().trim().min(1).max(4_000),
    alternatives: z.array(z.string().trim().min(1).max(4_000)),
    correlationId: EntityIdSchema.optional(),
  })
  .strict();
export type PlanBlocker = z.infer<typeof PlanBlockerSchema>;

export const DependencyPreparationPermissionsSchema = z
  .object({
    repositoryWrite: z.literal(false),
    outboundNetwork: z.literal('dependency_mirror'),
    allowedRegistries: z.array(z.enum(['npm', 'pypi'])).min(1),
  })
  .strict();
export type DependencyPreparationPermissions = z.infer<
  typeof DependencyPreparationPermissionsSchema
>;

export const ExecutionPermissionsSchema = z
  .object({
    repositoryWrite: z.literal(false),
    outboundNetwork: z.literal('none'),
    maxCpu: z.number().positive().max(2),
    maxMemoryMb: z.number().int().positive().max(4_096),
    maxPhaseSeconds: z.number().int().positive().max(1_800),
  })
  .strict();
export type ExecutionPermissions = z.infer<typeof ExecutionPermissionsSchema>;

/** @deprecated Use ExecutionPermissionsSchema for sandbox execution. */
export const SandboxPermissionsSchema = ExecutionPermissionsSchema;
export type SandboxPermissions = ExecutionPermissions;

export const RequirementPlanSchema = z
  .object({
    requirementId: EntityIdSchema,
    relevantFiles: z.array(z.string().trim().min(1).max(1_024)),
    existingEvidence: z.array(z.string().trim().min(1).max(4_000)),
    missingEvidence: z.array(z.string().trim().min(1).max(4_000)),
    generatedTestIds: z.array(EntityIdSchema),
    commandIds: z.array(EntityIdSchema),
    securityNotes: z.array(z.string().trim().min(1).max(4_000)),
  })
  .strict();
export type RequirementPlan = z.infer<typeof RequirementPlanSchema>;

export const VerificationPlanSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('verification_plan'),
  sourceSnapshotId: EntityIdSchema,
  intentContractId: EntityIdSchema,
  status: PlanStatusSchema,
  requirementPlans: z.array(RequirementPlanSchema).min(1),
  commands: z.array(CommandSpecSchema).min(1),
  warnings: z.array(PlanWarningSchema),
  blockers: z.array(PlanBlockerSchema),
  dependencyPreparationPermissions: DependencyPreparationPermissionsSchema,
  executionPermissions: ExecutionPermissionsSchema,
  approvedAt: IsoTimestampSchema.nullable(),
})
  .strict()
  .superRefine((plan, context) => {
    if (plan.status === 'approved' && plan.blockers.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['blockers'],
        message: 'An approved plan cannot retain blockers',
      });
    }
    if (plan.status === 'approved' && plan.approvedAt === null) {
      context.addIssue({
        code: 'custom',
        path: ['approvedAt'],
        message: 'An approved plan requires an approval timestamp',
      });
    }
  });
export type VerificationPlan = z.infer<typeof VerificationPlanSchema>;

export const GeneratedTestSchema = z
  .object({
    id: EntityIdSchema,
    requirementId: EntityIdSchema,
    path: z.string().trim().min(1).max(1_024),
    framework: z.enum(['pytest', 'jest', 'vitest', 'node_test']),
    contentHash: Sha256Schema,
    artifact: ArtifactReferenceSchema,
  })
  .strict();
export type GeneratedTest = z.infer<typeof GeneratedTestSchema>;

export const GeneratedTestSetSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('generated_test_set'),
  sourceSnapshotId: EntityIdSchema,
  intentContractId: EntityIdSchema,
  verificationPlanId: EntityIdSchema,
  tests: z.array(GeneratedTestSchema),
}).strict();
export type GeneratedTestSet = z.infer<typeof GeneratedTestSetSchema>;

export const VerificationRunSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('run'),
  sourceSnapshotId: EntityIdSchema,
  intentContractId: EntityIdSchema,
  verificationPlanId: EntityIdSchema,
  generatedTestSetId: EntityIdSchema,
  stage: VerificationStageSchema,
  status: WorkflowStatusSchema,
  sourceHash: Sha256Schema,
  results: z.array(RequirementResultSchema),
  regressionStatus: z.enum(['passed', 'failed', 'not_run']),
  eventCursor: z.number().int().nonnegative(),
  startedAt: IsoTimestampSchema.nullable(),
  completedAt: IsoTimestampSchema.nullable(),
}).strict();
export type VerificationRun = z.infer<typeof VerificationRunSchema>;

export const FixAttemptSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('fix_attempt'),
  runId: EntityIdSchema,
  mode: FixModeSchema,
  status: FixAttemptStatusSchema,
  requirementIds: z.array(EntityIdSchema).min(1),
  affectedFiles: z.array(z.string().trim().min(1).max(1_024)),
  baseSourceHash: Sha256Schema,
  patchHash: Sha256Schema.nullable(),
  patchArtifact: ArtifactReferenceSchema.nullable(),
  sandboxApprovedAt: IsoTimestampSchema.nullable(),
  reverifiedRunId: EntityIdSchema.nullable(),
})
  .strict()
  .superRefine((fix, context) => {
    if (
      (fix.status === 'applying' || fix.status === 'applied' || fix.status === 'succeeded') &&
      fix.sandboxApprovedAt === null
    ) {
      context.addIssue({
        code: 'custom',
        path: ['sandboxApprovedAt'],
        message: 'An applying, applied, or succeeded fix requires explicit sandbox approval',
      });
    }
  });
export type FixAttempt = z.infer<typeof FixAttemptSchema>;

const ReportRecordSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('report'),
  runId: EntityIdSchema,
  kind: ReportKindSchema,
  approvalStatus: ApprovalStatusSchema,
  confirmedInScopeRequirementIds: z.array(EntityIdSchema),
  coverage: CoverageSummarySchema,
  regressionsPassed: z.boolean(),
  requirementResults: z.array(RequirementResultSchema),
  html: ArtifactReferenceSchema,
  pdf: ArtifactReferenceSchema,
  signedJson: ArtifactReferenceSchema,
  approvedAt: IsoTimestampSchema.nullable(),
}).strict();

export const ReportSchema = ReportRecordSchema.superRefine((report, context) => {
  const requirementIds = report.confirmedInScopeRequirementIds;
  const resultIds = report.requirementResults.map((result) => result.requirementId);
  const uniqueRequirementIds = new Set(requirementIds);
  const uniqueResultIds = new Set(resultIds);
  const hasUniqueIds =
    uniqueRequirementIds.size === requirementIds.length &&
    uniqueResultIds.size === resultIds.length;
  const hasExactResultSet =
    hasUniqueIds &&
    requirementIds.length === resultIds.length &&
    requirementIds.every((requirementId) => uniqueResultIds.has(requirementId));
  const verifiedResultCount = report.requirementResults.filter(
    (result) => result.status === 'verified',
  ).length;
  const expectedTotal = requirementIds.length;
  const expectedUncovered = expectedTotal - verifiedResultCount;
  const expectedPercentage =
    expectedTotal === 0 ? null : (verifiedResultCount / expectedTotal) * 100;
  const coverageMatchesResults =
    report.coverage.totalInScope === expectedTotal &&
    report.coverage.verified === verifiedResultCount &&
    report.coverage.uncovered === expectedUncovered &&
    report.coverage.percentage === expectedPercentage;
  const hasVerifiedDeterministicResults =
    hasExactResultSet &&
    expectedTotal > 0 &&
    report.requirementResults.every((result) => result.status === 'verified');

  if (!hasExactResultSet) {
    context.addIssue({
      code: 'custom',
      path: ['requirementResults'],
      message: 'Requirement result IDs must exactly match confirmed in-scope requirement IDs',
    });
  }
  if (report.requirementResults.some((result) => result.status === 'out_of_scope')) {
    context.addIssue({
      code: 'custom',
      path: ['requirementResults'],
      message: 'A confirmed in-scope requirement cannot have an out-of-scope result',
    });
  }
  if (!coverageMatchesResults) {
    context.addIssue({
      code: 'custom',
      path: ['coverage'],
      message: 'Coverage must be derived from the exact confirmed in-scope requirement results',
    });
  }
  if (
    report.kind === 'verified' &&
    (!hasVerifiedDeterministicResults || !coverageMatchesResults || !report.regressionsPassed)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['kind'],
      message:
        'A verified report requires deterministic verified results for every confirmed in-scope requirement and passing regressions',
    });
  }
  if (report.approvalStatus === 'approved' && report.approvedAt === null) {
    context.addIssue({
      code: 'custom',
      path: ['approvedAt'],
      message: 'An approved report requires an approval timestamp',
    });
  }
});
export type Report = z.infer<typeof ReportSchema>;

export const ApprovedVerifiedReportSchema = ReportSchema.refine(
  (report) =>
    report.kind === 'verified' &&
    report.approvalStatus === 'approved' &&
    report.approvedAt !== null &&
    report.confirmedInScopeRequirementIds.length > 0 &&
    report.requirementResults.length === report.confirmedInScopeRequirementIds.length &&
    report.requirementResults.every((result) => result.status === 'verified') &&
    report.regressionsPassed,
  { message: 'Publication requires an approved, fully verified, regression-free report' },
);
export type ApprovedVerifiedReport = z.infer<typeof ApprovedVerifiedReportSchema>;

const PublicationRecordSchema = VersionedArtifactMetadataSchema.safeExtend({
  artifactType: z.literal('publication'),
  reportId: EntityIdSchema,
  status: PublicationStatusSchema,
  repository: z.string().trim().min(3).max(255),
  baseBranch: z.string().trim().min(1).max(255),
  checkedBaseSha: GitCommitShaSchema,
  currentBaseSha: GitCommitShaSchema,
  verifiedCommitSha: GitCommitShaSchema,
  proposedBranch: z.string().trim().min(1).max(255),
  pullRequestNumber: z.number().int().positive().nullable(),
  pullRequestUrl: z.url().nullable(),
}).strict();

export const PublicationSchema = PublicationRecordSchema.superRefine((publication, context) => {
  if (
    publication.status === 'succeeded' &&
    (publication.pullRequestNumber === null || publication.pullRequestUrl === null)
  ) {
    context.addIssue({
      code: 'custom',
      message: 'A successful publication requires a pull request number and URL',
    });
  }
});
export type Publication = z.infer<typeof PublicationSchema>;

export const CommandExecutionSchema = z
  .object({
    command: CommandSpecSchema,
    exitCode: z.number().int().nullable(),
    startedAt: IsoTimestampSchema,
    completedAt: IsoTimestampSchema,
    normalizedLog: ArtifactReferenceSchema,
  })
  .strict();
export type CommandExecution = z.infer<typeof CommandExecutionSchema>;

export const ModelInvocationSchema = z
  .object({
    stage: z.string().trim().min(1).max(100),
    model: z.string().trim().min(1).max(100),
    modelVersion: z.string().trim().min(1).max(100),
    promptVersion: z.string().trim().min(1).max(100),
    responseSchemaVersion: z.string().trim().min(1).max(100),
  })
  .strict();
export type ModelInvocation = z.infer<typeof ModelInvocationSchema>;

export const ProvenanceRecordSchema = z
  .object({
    id: EntityIdSchema,
    runId: EntityIdSchema,
    createdAt: IsoTimestampSchema,
    commands: z.array(CommandExecutionSchema),
    sourceHash: Sha256Schema,
    testHash: Sha256Schema.nullable(),
    patchHash: Sha256Schema.nullable(),
    runnerImageDigest: Sha256Schema,
    toolVersions: z.record(z.string().trim().min(1), z.string().trim().min(1)),
    modelInvocations: z.array(ModelInvocationSchema),
    beforeCommitSha: GitCommitShaSchema.nullable(),
    afterCommitSha: GitCommitShaSchema.nullable(),
  })
  .strict();
export type ProvenanceRecord = z.infer<typeof ProvenanceRecordSchema>;

export const RunEventSchema = z
  .object({
    id: z.number().int().positive(),
    runId: EntityIdSchema,
    phase: z.string().trim().min(1).max(100),
    status: WorkflowStatusSchema,
    requirementId: EntityIdSchema.optional(),
    safeMessage: z.string().trim().min(1).max(2_000),
    timestamp: IsoTimestampSchema,
    artifactReference: ArtifactReferenceSchema.optional(),
  })
  .strict();
export type RunEvent = z.infer<typeof RunEventSchema>;

export const VersionedArtifactSchema = z.union([
  SourceSnapshotSchema,
  IntentContractSchema,
  VerificationPlanSchema,
  GeneratedTestSetSchema,
  VerificationRunSchema,
  FixAttemptSchema,
  ReportSchema,
  PublicationSchema,
]);
export type VersionedArtifact = z.infer<typeof VersionedArtifactSchema>;
