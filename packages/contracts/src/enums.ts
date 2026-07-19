import { z } from 'zod';

export const verificationStages = [
  'project',
  'intent',
  'plan',
  'verify',
  'resolve',
  'report',
] as const;
export const VerificationStageSchema = z.enum(verificationStages);
export type VerificationStage = z.infer<typeof VerificationStageSchema>;

export const workflowStatuses = [
  'draft',
  'queued',
  'running',
  'waiting_for_input',
  'succeeded',
  'failed',
  'cancelled',
  'stale',
] as const;
export const WorkflowStatusSchema = z.enum(workflowStatuses);
export type WorkflowStatus = z.infer<typeof WorkflowStatusSchema>;

export const requirementStatuses = [
  'verified',
  'unmet',
  'inconclusive',
  'not_run',
  'out_of_scope',
] as const;
export const RequirementStatusSchema = z.enum(requirementStatuses);
export type RequirementStatus = z.infer<typeof RequirementStatusSchema>;

export const sourceKinds = ['github', 'zip', 'demo'] as const;
export const SourceKindSchema = z.enum(sourceKinds);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const fixModes = [
  'patch_only',
  'patch_and_reverify',
  'verified_pr',
  'explain_first',
] as const;
export const FixModeSchema = z.enum(fixModes);
export type FixMode = z.infer<typeof FixModeSchema>;

export const fixAttemptStatuses = [
  'draft',
  'queued',
  'running',
  'waiting_for_input',
  'applying',
  'applied',
  'succeeded',
  'failed',
  'cancelled',
  'stale',
] as const;
export const FixAttemptStatusSchema = z.enum(fixAttemptStatuses);
export type FixAttemptStatus = z.infer<typeof FixAttemptStatusSchema>;

export const artifactKinds = [
  'source_snapshot',
  'intent_contract',
  'verification_plan',
  'generated_test_set',
  'run',
  'fix_attempt',
  'report',
  'publication',
] as const;
export const ArtifactKindSchema = z.enum(artifactKinds);
export type ArtifactKind = z.infer<typeof ArtifactKindSchema>;

export const requirementOrigins = ['explicit', 'inferred'] as const;
export const RequirementOriginSchema = z.enum(requirementOrigins);
export type RequirementOrigin = z.infer<typeof RequirementOriginSchema>;

export const requirementDecisions = [
  'pending',
  'accepted',
  'edited',
  'optional',
  'removed',
] as const;
export const RequirementDecisionSchema = z.enum(requirementDecisions);
export type RequirementDecision = z.infer<typeof RequirementDecisionSchema>;

export const reportKinds = ['partial', 'verified'] as const;
export const ReportKindSchema = z.enum(reportKinds);
export type ReportKind = z.infer<typeof ReportKindSchema>;

export const approvalStatuses = ['draft', 'approved', 'rejected'] as const;
export const ApprovalStatusSchema = z.enum(approvalStatuses);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const planStatuses = ['draft', 'blocked', 'approved'] as const;
export const PlanStatusSchema = z.enum(planStatuses);
export type PlanStatus = z.infer<typeof PlanStatusSchema>;

export const publicationStatuses = [
  'draft',
  'queued',
  'running',
  'succeeded',
  'failed',
  'stale',
] as const;
export const PublicationStatusSchema = z.enum(publicationStatuses);
export type PublicationStatus = z.infer<typeof PublicationStatusSchema>;

export const evidenceKinds = [
  'runtime',
  'existing_test',
  'generated_test',
  'model_explanation',
  'user_context',
] as const;
export const EvidenceKindSchema = z.enum(evidenceKinds);
export type EvidenceKind = z.infer<typeof EvidenceKindSchema>;
