import { z } from 'zod';

import { MutationRequestEnvelopeSchema } from './mutations.js';
import {
  ApprovedVerifiedReportSchema,
  ArtifactReferenceSchema,
  EntityIdSchema,
  GitCommitShaSchema,
  PublicationSchema,
} from './schemas.js';

const ClearBranchStateSchema = z
  .object({
    status: z.literal('clear'),
    expectedBaseSha: GitCommitShaSchema,
    actualBaseSha: GitCommitShaSchema,
    verifiedPublicationAllowed: z.literal(true),
  })
  .strict()
  .superRefine((state, context) => {
    if (state.expectedBaseSha !== state.actualBaseSha) {
      context.addIssue({
        code: 'custom',
        path: ['actualBaseSha'],
        message: 'A clear drift state requires the expected and actual base SHAs to match',
      });
    }
  });

const DetectedBranchDriftSchema = z
  .object({
    status: z.literal('detected'),
    expectedBaseSha: GitCommitShaSchema,
    actualBaseSha: GitCommitShaSchema,
    requiredActions: z.tuple([z.literal('reapply_patch'), z.literal('full_reverification')]),
    verifiedPublicationAllowed: z.literal(false),
  })
  .strict();

const ResolvedBranchDriftSchema = z
  .object({
    status: z.literal('resolved'),
    expectedBaseSha: GitCommitShaSchema,
    actualBaseSha: GitCommitShaSchema,
    patchReapplicationRunId: EntityIdSchema,
    fullReverificationRunId: EntityIdSchema,
    reverifiedReportId: EntityIdSchema,
    verifiedPublicationAllowed: z.literal(true),
  })
  .strict();

export const BranchDriftStateSchema = z.union([
  ClearBranchStateSchema,
  DetectedBranchDriftSchema,
  ResolvedBranchDriftSchema,
]);
export type BranchDriftState = z.infer<typeof BranchDriftStateSchema>;

const PublishableBranchStateSchema = z.union([ClearBranchStateSchema, ResolvedBranchDriftSchema]);

export const PublicationRequestSchema = MutationRequestEnvelopeSchema.extend({
  publication: PublicationSchema,
  report: ApprovedVerifiedReportSchema,
  patch: ArtifactReferenceSchema,
  driftState: PublishableBranchStateSchema,
})
  .strict()
  .superRefine((request, context) => {
    if (request.publication.reportId !== request.report.id) {
      context.addIssue({
        code: 'custom',
        path: ['publication', 'reportId'],
        message: 'Publication and report identifiers must match',
      });
    }
    if (
      request.authorization.projectId !== request.publication.projectId ||
      request.authorization.projectId !== request.report.projectId
    ) {
      context.addIssue({
        code: 'custom',
        path: ['authorization', 'projectId'],
        message: 'Authorization must target the publication project',
      });
    }
    if (!request.authorization.permissions.includes('publish')) {
      context.addIssue({
        code: 'custom',
        path: ['authorization', 'permissions'],
        message: 'Publication requires publish permission',
      });
    }
    if (request.driftState.expectedBaseSha !== request.publication.checkedBaseSha) {
      context.addIssue({
        code: 'custom',
        path: ['driftState', 'expectedBaseSha'],
        message: 'Drift must be checked against the publication checked base SHA',
      });
    }
    if (request.driftState.actualBaseSha !== request.publication.currentBaseSha) {
      context.addIssue({
        code: 'custom',
        path: ['driftState', 'actualBaseSha'],
        message: 'Drift must record the publication current base SHA',
      });
    }
    if (
      request.driftState.status === 'resolved' &&
      request.driftState.reverifiedReportId !== request.report.id
    ) {
      context.addIssue({
        code: 'custom',
        path: ['driftState', 'reverifiedReportId'],
        message: 'Resolved drift must reference the fully reverified report being published',
      });
    }
  });
export type PublicationRequest = z.infer<typeof PublicationRequestSchema>;
