import { z } from 'zod';

import { SourceKindSchema } from './enums.js';
import {
  ArtifactReferenceSchema,
  EntityIdSchema,
  GitCommitShaSchema,
  IsoTimestampSchema,
  Sha256Schema,
} from './schemas.js';

export const runtimeModes = ['fixture', 'live'] as const;
export const RuntimeModeSchema = z.enum(runtimeModes);
export type RuntimeMode = z.infer<typeof RuntimeModeSchema>;

export const environmentNames = ['local', 'staging', 'production'] as const;
export const EnvironmentNameSchema = z.enum(environmentNames);
export type EnvironmentName = z.infer<typeof EnvironmentNameSchema>;

const ExternalGitHubIdSchema = z.string().regex(/^\d+$/, 'Expected a numeric GitHub identifier');

export const GitHubInstallationCallbackSchema = z
  .object({
    state: z.string().trim().min(1).max(2_048),
    installationId: ExternalGitHubIdSchema,
    setupAction: z.enum(['install', 'update']),
  })
  .strict();
export type GitHubInstallationCallback = z.infer<typeof GitHubInstallationCallbackSchema>;

export const GitHubRepositoryPermissionsSchema = z
  .object({
    admin: z.boolean(),
    maintain: z.boolean(),
    push: z.boolean(),
    triage: z.boolean(),
    pull: z.boolean(),
  })
  .strict();
export type GitHubRepositoryPermissions = z.infer<typeof GitHubRepositoryPermissionsSchema>;

export const GitHubRepositoryPermissionSnapshotSchema = z
  .object({
    repositoryId: ExternalGitHubIdSchema,
    repository: z
      .string()
      .trim()
      .regex(/^[^/\s]+\/[^/\s]+$/, 'Expected an owner/repository name')
      .max(255),
    defaultBranch: z.string().trim().min(1).max(255),
    private: z.boolean(),
    permissions: GitHubRepositoryPermissionsSchema,
    capturedAt: IsoTimestampSchema,
  })
  .strict();
export type GitHubRepositoryPermissionSnapshot = z.infer<
  typeof GitHubRepositoryPermissionSnapshotSchema
>;

export const MultipartUploadPartSchema = z
  .object({
    partNumber: z.number().int().positive().max(10_000),
    uploadUrl: z.url(),
    expiresAt: IsoTimestampSchema,
  })
  .strict();
export type MultipartUploadPart = z.infer<typeof MultipartUploadPartSchema>;

export const MultipartZipUploadInitiationSchema = z
  .object({
    uploadSessionId: EntityIdSchema,
    projectId: EntityIdSchema,
    fileName: z.string().trim().min(1).max(255),
    contentType: z.literal('application/zip'),
    expectedSizeBytes: z.number().int().nonnegative(),
    bucket: z.string().trim().min(1).max(255),
    key: z.string().trim().min(1).max(1_024),
    uploadId: z.string().trim().min(1).max(2_048),
    expiresAt: IsoTimestampSchema,
    parts: z.array(MultipartUploadPartSchema).min(1).max(10_000),
  })
  .strict()
  .superRefine((initiation, context) => {
    const partNumbers = initiation.parts.map((part) => part.partNumber);
    if (new Set(partNumbers).size !== partNumbers.length) {
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'Multipart upload part numbers must be unique',
      });
    }
  });
export type MultipartZipUploadInitiation = z.infer<
  typeof MultipartZipUploadInitiationSchema
>;

export const CompletedMultipartUploadPartSchema = z
  .object({
    partNumber: z.number().int().positive().max(10_000),
    etag: z.string().trim().min(1).max(1_024),
  })
  .strict();
export type CompletedMultipartUploadPart = z.infer<
  typeof CompletedMultipartUploadPartSchema
>;

export const MultipartZipUploadCompletionSchema = z
  .object({
    uploadSessionId: EntityIdSchema,
    parts: z.array(CompletedMultipartUploadPartSchema).min(1).max(10_000),
    sha256: Sha256Schema,
    sizeBytes: z.number().int().nonnegative(),
    completedAt: IsoTimestampSchema,
  })
  .strict()
  .superRefine((completion, context) => {
    const partNumbers = completion.parts.map((part) => part.partNumber);
    if (new Set(partNumbers).size !== partNumbers.length) {
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'Completed multipart upload part numbers must be unique',
      });
    }
  });
export type MultipartZipUploadCompletion = z.infer<
  typeof MultipartZipUploadCompletionSchema
>;

export const SourceImportResultSchema = z
  .object({
    projectId: EntityIdSchema,
    sourceConnectionId: EntityIdSchema.nullable(),
    sourceSnapshotId: EntityIdSchema,
    kind: SourceKindSchema,
    source: ArtifactReferenceSchema,
    contentDigest: Sha256Schema,
    importedAt: IsoTimestampSchema,
  })
  .strict();
export type SourceImportResult = z.infer<typeof SourceImportResultSchema>;

export const deterministicApplicationOutcomeStatuses = [
  'verified',
  'unmet',
  'inconclusive',
  'not_run',
  'out_of_scope',
] as const;
export const DeterministicApplicationOutcomeStatusSchema = z.enum(
  deterministicApplicationOutcomeStatuses,
);
export type DeterministicApplicationOutcomeStatus = z.infer<
  typeof DeterministicApplicationOutcomeStatusSchema
>;

export const DeterministicApplicationOutcomeSchema = z
  .object({
    requirementId: EntityIdSchema,
    status: DeterministicApplicationOutcomeStatusSchema,
    deterministic: z.literal(true),
    safeMessage: z.string().trim().min(1).max(2_000),
  })
  .strict();
export type DeterministicApplicationOutcome = z.infer<
  typeof DeterministicApplicationOutcomeSchema
>;

export const PhaseInputEnvelopeSchema = z
  .object({
    schemaVersion: z.literal(1),
    runId: EntityIdSchema,
    phase: z.string().trim().min(1).max(128),
    correlationId: EntityIdSchema,
    status: z.enum(['queued', 'running']),
    safeMessage: z.string().trim().min(1).max(2_000),
    immutableArtifacts: z.array(ArtifactReferenceSchema),
    inputDigest: Sha256Schema,
    createdAt: IsoTimestampSchema,
  })
  .strict();
export type PhaseInputEnvelope = z.infer<typeof PhaseInputEnvelopeSchema>;

export const PhaseOutputEnvelopeSchema = z
  .object({
    schemaVersion: z.literal(1),
    runId: EntityIdSchema,
    phase: z.string().trim().min(1).max(128),
    correlationId: EntityIdSchema,
    status: z.enum(['succeeded', 'infrastructure_failed', 'cancelled']),
    safeMessage: z.string().trim().min(1).max(2_000),
    immutableArtifacts: z.array(ArtifactReferenceSchema),
    inputDigest: Sha256Schema,
    outputDigest: Sha256Schema.nullable(),
    startedAt: IsoTimestampSchema,
    completedAt: IsoTimestampSchema,
    applicationOutcome: DeterministicApplicationOutcomeSchema.optional(),
  })
  .strict()
  .superRefine((output, context) => {
    if (output.status === 'succeeded' && output.outputDigest === null) {
      context.addIssue({
        code: 'custom',
        path: ['outputDigest'],
        message: 'A successful phase requires an output digest',
      });
    }
    if (output.status !== 'succeeded' && output.applicationOutcome !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['applicationOutcome'],
        message: 'Infrastructure failures and cancellations cannot carry requirement outcomes',
      });
    }
    if (Date.parse(output.completedAt) < Date.parse(output.startedAt)) {
      context.addIssue({
        code: 'custom',
        path: ['completedAt'],
        message: 'Phase completion cannot precede its start',
      });
    }
  });
export type PhaseOutputEnvelope = z.infer<typeof PhaseOutputEnvelopeSchema>;

export const KmsReportSignatureMetadataSchema = z
  .object({
    algorithm: z.enum([
      'RSASSA_PKCS1_V1_5_SHA_256',
      'RSASSA_PSS_SHA_256',
      'ECDSA_SHA_256',
    ]),
    keyId: z.string().trim().min(1).max(2_048),
    signature: z
      .string()
      .regex(
        /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
        'Expected a base64 signature',
      )
      .min(4, 'Expected a base64 signature'),
    canonicalJsonDigest: Sha256Schema,
    pdfDigest: Sha256Schema,
  })
  .strict();
export type KmsReportSignatureMetadata = z.infer<typeof KmsReportSignatureMetadataSchema>;

/** Acronym-preserving alias for callers that use AWS KMS naming. */
export const KMSReportSignatureMetadataSchema = KmsReportSignatureMetadataSchema;
export type KMSReportSignatureMetadata = KmsReportSignatureMetadata;

export const GitHubPublicationResultSchema = z
  .object({
    repository: z
      .string()
      .trim()
      .regex(/^[^/\s]+\/[^/\s]+$/, 'Expected an owner/repository name')
      .max(255),
    branch: z.string().trim().min(1).max(255),
    baseSha: GitCommitShaSchema,
    commitSha: GitCommitShaSchema,
    pullRequestNumber: z.number().int().positive(),
    pullRequestUrl: z.url(),
    reused: z.boolean(),
  })
  .strict();
export type GitHubPublicationResult = z.infer<typeof GitHubPublicationResultSchema>;
