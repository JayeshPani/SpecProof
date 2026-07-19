-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'suspended', 'deletion_pending', 'deleted');

-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('github', 'zip', 'demo');

-- CreateEnum
CREATE TYPE "SourceConnectionStatus" AS ENUM ('active', 'revoked', 'error', 'archived');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('draft', 'confirmed', 'superseded');

-- CreateEnum
CREATE TYPE "RequirementOrigin" AS ENUM ('explicit', 'inferred', 'user_added');

-- CreateEnum
CREATE TYPE "RequirementDisposition" AS ENUM ('pending_review', 'in_scope', 'optional', 'removed', 'out_of_scope');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('draft', 'blocked', 'approved', 'superseded');

-- CreateEnum
CREATE TYPE "PlanIssueSeverity" AS ENUM ('warning', 'blocker');

-- CreateEnum
CREATE TYPE "PlanIssueStatus" AS ENUM ('open', 'accepted', 'resolved_in_version', 'waived');

-- CreateEnum
CREATE TYPE "GeneratedTestSetStatus" AS ENUM ('proposed', 'approved', 'rejected', 'superseded');

-- CreateEnum
CREATE TYPE "GeneratedTestStatus" AS ENUM ('proposed', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "TestFramework" AS ENUM ('pytest', 'jest', 'vitest', 'node_test');

-- CreateEnum
CREATE TYPE "VerificationStage" AS ENUM ('project', 'intent', 'plan', 'verify', 'resolve', 'report');

-- CreateEnum
CREATE TYPE "WorkflowStatus" AS ENUM ('draft', 'queued', 'running', 'waiting_for_input', 'succeeded', 'failed', 'cancelled', 'stale');

-- CreateEnum
CREATE TYPE "ResolveState" AS ENUM ('pending', 'skipped', 'needs_attention', 'in_progress', 'resolved');

-- CreateEnum
CREATE TYPE "RunFailureKind" AS ENUM ('system_error', 'unsupported_repository', 'policy_blocker', 'timeout', 'capacity', 'cancelled');

-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('verified', 'unmet', 'inconclusive', 'not_run', 'out_of_scope');

-- CreateEnum
CREATE TYPE "EvidenceKind" AS ENUM ('command', 'test_result', 'reproduction', 'code_reference', 'normalized_log', 'model_explanation', 'user_context');

-- CreateEnum
CREATE TYPE "EvidenceSource" AS ENUM ('deterministic_runtime', 'repository', 'model', 'user', 'system');

-- CreateEnum
CREATE TYPE "FixMode" AS ENUM ('patch_only', 'patch_and_reverify', 'verified_pr', 'explain_first');

-- CreateEnum
CREATE TYPE "FixAttemptStatus" AS ENUM ('proposed', 'waiting_for_approval', 'applying', 'applied', 'reverifying', 'succeeded', 'failed', 'rejected', 'cancelled', 'stale');

-- CreateEnum
CREATE TYPE "ReportKind" AS ENUM ('partial', 'verified');

-- CreateEnum
CREATE TYPE "ReportDecisionKind" AS ENUM ('approved', 'rejected');

-- CreateEnum
CREATE TYPE "PublicationKind" AS ENUM ('github_pull_request');

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('draft', 'queued', 'checking_drift', 'publishing', 'succeeded', 'authentication_failed', 'drifted', 'duplicate', 'failed', 'cancelled', 'stale');

-- CreateEnum
CREATE TYPE "ArtifactKind" AS ENUM ('source_bundle', 'supporting_context', 'generated_test', 'raw_log', 'normalized_log', 'patch', 'diff', 'report_html', 'report_pdf', 'report_json', 'evidence_bundle', 'dependency_bundle', 'project_map', 'other');

-- CreateEnum
CREATE TYPE "ArtifactSubjectType" AS ENUM ('source_snapshot', 'intent_contract', 'verification_plan', 'generated_test_set', 'generated_test', 'verification_run', 'run_event', 'finding', 'fix_attempt', 'report', 'publication', 'provenance');

-- CreateEnum
CREATE TYPE "ProvenanceKind" AS ENUM ('source_import', 'contract_generation', 'repository_mapping', 'plan_generation', 'dependency_preparation', 'command_execution', 'test_generation', 'evidence_adjudication', 'patch_generation', 'patch_application', 'report_generation', 'publication');

-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('in_progress', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('user', 'control_plane', 'workflow', 'system');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('accepted', 'rejected', 'succeeded', 'failed');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "name" VARCHAR(200),
    "imageUrl" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "verifiedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "providerAccountId" VARCHAR(255) NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "accessTokenCiphertext" TEXT,
    "refreshTokenCiphertext" TEXT,
    "idTokenCiphertext" TEXT,
    "tokenType" VARCHAR(64),
    "scope" TEXT,
    "expiresAt" TIMESTAMPTZ(6),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionTokenHash" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMPTZ(6),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "id" TEXT NOT NULL,
    "identifier" VARCHAR(320) NOT NULL,
    "tokenHash" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumedAt" TIMESTAMPTZ(6),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "archivedAt" TIMESTAMPTZ(6),
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_connections" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "status" "SourceConnectionStatus" NOT NULL DEFAULT 'active',
    "displayName" VARCHAR(255) NOT NULL,
    "externalLocator" VARCHAR(512),
    "githubInstallationId" VARCHAR(64),
    "githubOwner" VARCHAR(255),
    "githubRepository" VARCHAR(255),
    "defaultBranch" VARCHAR(255),
    "providerMetadata" JSONB,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "archivedAt" TIMESTAMPTZ(6),

    CONSTRAINT "source_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_drafts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceConnectionId" TEXT,
    "sourceSnapshotId" TEXT,
    "contractId" TEXT,
    "planId" TEXT,
    "currentRunId" TEXT,
    "previousDraftId" TEXT,
    "version" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "autosaveRevision" INTEGER NOT NULL DEFAULT 0,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'draft',
    "currentStage" "VerificationStage" NOT NULL DEFAULT 'project',
    "actionableStage" "VerificationStage" NOT NULL DEFAULT 'project',
    "resolveState" "ResolveState" NOT NULL DEFAULT 'pending',
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "autosavedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_snapshots" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceConnectionId" TEXT,
    "previousSnapshotId" TEXT,
    "bundleArtifactId" TEXT,
    "version" INTEGER NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "branch" VARCHAR(255),
    "commitSha" VARCHAR(64),
    "contentDigest" VARCHAR(128) NOT NULL,
    "detectedStack" JSONB,
    "importMetadata" JSONB,
    "importedAt" TIMESTAMPTZ(6) NOT NULL,
    "retentionUntil" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "source_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intent_contracts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceSnapshotId" TEXT NOT NULL,
    "previousContractId" TEXT,
    "contextArtifactId" TEXT,
    "version" INTEGER NOT NULL,
    "status" "ContractStatus" NOT NULL,
    "sourceIntent" TEXT NOT NULL,
    "supportingContextNote" TEXT,
    "contentHash" VARCHAR(128) NOT NULL,
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "confirmedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "intent_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requirements" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "previousRequirementId" TEXT,
    "reviewedById" TEXT,
    "logicalKey" VARCHAR(100) NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "origin" "RequirementOrigin" NOT NULL,
    "disposition" "RequirementDisposition" NOT NULL,
    "statement" TEXT NOT NULL,
    "rationale" TEXT,
    "verificationMethod" TEXT,
    "sourceReferences" JSONB,
    "contentHash" VARCHAR(128) NOT NULL,
    "reviewedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_plans" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceSnapshotId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "previousPlanId" TEXT,
    "approvedById" TEXT,
    "version" INTEGER NOT NULL,
    "status" "PlanStatus" NOT NULL,
    "summary" JSONB NOT NULL,
    "sandboxPolicy" JSONB NOT NULL,
    "commandManifest" JSONB NOT NULL,
    "contentHash" VARCHAR(128) NOT NULL,
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "approvedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_requirements" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "relevantFiles" JSONB NOT NULL,
    "existingEvidence" JSONB NOT NULL,
    "missingEvidence" JSONB NOT NULL,
    "generatedTestProposal" JSONB NOT NULL,
    "exactCommands" JSONB NOT NULL,
    "fixtureData" JSONB NOT NULL,
    "securityNotes" JSONB NOT NULL,
    "contentHash" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_issues" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "severity" "PlanIssueSeverity" NOT NULL,
    "status" "PlanIssueStatus" NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "message" TEXT NOT NULL,
    "preservedWork" TEXT,
    "recommendedAction" TEXT,
    "alternatives" JSONB,
    "correlationId" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_test_sets" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceSnapshotId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "previousTestSetId" TEXT,
    "version" INTEGER NOT NULL,
    "framework" "TestFramework" NOT NULL,
    "status" "GeneratedTestSetStatus" NOT NULL,
    "contentHash" VARCHAR(128) NOT NULL,
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generated_test_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_tests" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "testSetId" TEXT NOT NULL,
    "sourceArtifactId" TEXT,
    "name" VARCHAR(255) NOT NULL,
    "path" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "framework" "TestFramework" NOT NULL,
    "status" "GeneratedTestStatus" NOT NULL,
    "contentHash" VARCHAR(128) NOT NULL,
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generated_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_test_requirements" (
    "projectId" TEXT NOT NULL,
    "generatedTestId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generated_test_requirements_pkey" PRIMARY KEY ("generatedTestId","requirementId")
);

-- CreateTable
CREATE TABLE "verification_runs" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceSnapshotId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "generatedTestSetId" TEXT,
    "previousRunId" TEXT,
    "reverificationOfRunId" TEXT,
    "originFixAttemptId" TEXT,
    "reverificationAttempt" INTEGER,
    "cancelledById" TEXT,
    "version" INTEGER NOT NULL,
    "stage" "VerificationStage" NOT NULL,
    "status" "WorkflowStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "failureKind" "RunFailureKind",
    "failureCode" VARCHAR(128),
    "safeFailureMessage" TEXT,
    "orchestratorExecutionArn" VARCHAR(2048),
    "runnerImageDigest" VARCHAR(255),
    "coverageNumerator" INTEGER,
    "coverageDenominator" INTEGER,
    "coverageBasisHash" VARCHAR(128),
    "existingTestsPassed" INTEGER,
    "existingTestsTotal" INTEGER,
    "generatedTestsPassed" INTEGER,
    "generatedTestsTotal" INTEGER,
    "regressionChecksPassed" BOOLEAN,
    "queuedAt" TIMESTAMPTZ(6),
    "startedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "cancelledAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "run_events" (
    "id" BIGSERIAL NOT NULL,
    "projectId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "requirementId" TEXT,
    "artifactId" TEXT,
    "sequence" BIGINT NOT NULL,
    "stage" "VerificationStage" NOT NULL,
    "phase" VARCHAR(128) NOT NULL,
    "status" "WorkflowStatus" NOT NULL,
    "safeMessage" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "run_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "findings" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "status" "RequirementStatus" NOT NULL,
    "summary" TEXT NOT NULL,
    "expectedBehavior" TEXT,
    "actualBehavior" TEXT,
    "isCoverageEligible" BOOLEAN NOT NULL,
    "evidenceHash" VARCHAR(128) NOT NULL,
    "evaluatorModelName" VARCHAR(128),
    "evaluatorModelVersion" VARCHAR(128),
    "evaluatorPromptVersion" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finding_evidence" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "findingId" TEXT NOT NULL,
    "artifactId" TEXT,
    "kind" "EvidenceKind" NOT NULL,
    "source" "EvidenceSource" NOT NULL,
    "label" VARCHAR(255) NOT NULL,
    "deterministic" BOOLEAN NOT NULL,
    "filePath" TEXT,
    "lineStart" INTEGER,
    "lineEnd" INTEGER,
    "command" TEXT,
    "exitCode" INTEGER,
    "safeExcerpt" TEXT,
    "contentHash" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finding_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fix_attempts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "baseSnapshotId" TEXT NOT NULL,
    "previousFixAttemptId" TEXT,
    "approvedById" TEXT,
    "patchArtifactId" TEXT,
    "diffArtifactId" TEXT,
    "version" INTEGER NOT NULL,
    "mode" "FixMode" NOT NULL,
    "status" "FixAttemptStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "proposal" JSONB NOT NULL,
    "affectedFiles" JSONB NOT NULL,
    "patchHash" VARCHAR(128),
    "baseCommitSha" VARCHAR(64),
    "sandboxSnapshotDigest" VARCHAR(128),
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "safeFailureMessage" TEXT,
    "approvedAt" TIMESTAMPTZ(6),
    "appliedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "fix_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fix_attempt_requirements" (
    "projectId" TEXT NOT NULL,
    "fixAttemptId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "findingId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fix_attempt_requirements_pkey" PRIMARY KEY ("fixAttemptId","requirementId")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "sourceSnapshotId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "fixAttemptId" TEXT,
    "previousReportId" TEXT,
    "htmlArtifactId" TEXT NOT NULL,
    "pdfArtifactId" TEXT NOT NULL,
    "jsonArtifactId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" "ReportKind" NOT NULL,
    "coverageNumerator" INTEGER NOT NULL,
    "coverageDenominator" INTEGER NOT NULL,
    "coverageBasisHash" VARCHAR(128) NOT NULL,
    "regressionChecksPassed" BOOLEAN NOT NULL,
    "contentHash" VARCHAR(128) NOT NULL,
    "signatureKeyId" VARCHAR(255) NOT NULL,
    "signature" TEXT NOT NULL,
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_decisions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" "ReportDecisionKind" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "publications" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "sourceConnectionId" TEXT NOT NULL,
    "previousPublicationId" TEXT,
    "driftReverifiedRunId" TEXT,
    "requestedById" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" "PublicationKind" NOT NULL,
    "status" "PublicationStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "baseBranch" VARCHAR(255) NOT NULL,
    "expectedBaseSha" VARCHAR(64) NOT NULL,
    "checkedBaseSha" VARCHAR(64),
    "verifiedCommitSha" VARCHAR(64) NOT NULL,
    "proposedBranch" VARCHAR(255) NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "bodyHash" VARCHAR(128) NOT NULL,
    "remoteBranch" VARCHAR(255),
    "remotePullRequestId" VARCHAR(128),
    "remotePullRequestNumber" INTEGER,
    "remoteUrl" TEXT,
    "driftDetectedAt" TIMESTAMPTZ(6),
    "failureCode" VARCHAR(128),
    "safeFailureMessage" TEXT,
    "startedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "publications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artifacts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "ArtifactKind" NOT NULL,
    "storageProvider" VARCHAR(32) NOT NULL DEFAULT 's3',
    "storageBucket" VARCHAR(255) NOT NULL,
    "storageRegion" VARCHAR(64) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "contentType" VARCHAR(255) NOT NULL,
    "contentHash" VARCHAR(128) NOT NULL,
    "byteSize" BIGINT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "encryptionKeyRef" VARCHAR(512),
    "retentionUntil" TIMESTAMPTZ(6),
    "expiresAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artifact_links" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "subjectType" "ArtifactSubjectType" NOT NULL,
    "subjectId" TEXT NOT NULL,
    "purpose" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "artifact_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provenance_records" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "runId" TEXT,
    "findingId" TEXT,
    "fixAttemptId" TEXT,
    "reportId" TEXT,
    "publicationId" TEXT,
    "normalizedLogArtifactId" TEXT,
    "kind" "ProvenanceKind" NOT NULL,
    "stage" "VerificationStage",
    "phase" VARCHAR(128),
    "command" TEXT,
    "exitCode" INTEGER,
    "sourceHash" VARCHAR(128),
    "testHash" VARCHAR(128),
    "patchHash" VARCHAR(128),
    "inputDigest" VARCHAR(128),
    "outputDigest" VARCHAR(128),
    "runnerImageDigest" VARCHAR(255),
    "toolName" VARCHAR(128),
    "toolVersion" VARCHAR(128),
    "modelName" VARCHAR(128),
    "modelVersion" VARCHAR(128),
    "promptName" VARCHAR(128),
    "promptVersion" VARCHAR(128),
    "beforeCommitSha" VARCHAR(64),
    "afterCommitSha" VARCHAR(64),
    "safeMetadata" JSONB,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provenance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,
    "scope" VARCHAR(255) NOT NULL,
    "key" VARCHAR(255) NOT NULL,
    "requestHash" VARCHAR(128) NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'in_progress',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "responseStatus" INTEGER,
    "responseBody" JSONB,
    "responseResourceType" VARCHAR(100),
    "responseResourceId" VARCHAR(255),
    "lockedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" BIGSERIAL NOT NULL,
    "projectId" TEXT,
    "actorUserId" TEXT,
    "idempotencyRecordId" TEXT,
    "actorType" "AuditActorType" NOT NULL,
    "action" VARCHAR(255) NOT NULL,
    "entityType" VARCHAR(100) NOT NULL,
    "entityId" VARCHAR(255) NOT NULL,
    "outcome" "AuditOutcome" NOT NULL,
    "correlationId" VARCHAR(128),
    "requestId" VARCHAR(128),
    "ipHash" VARCHAR(128),
    "userAgentHash" VARCHAR(128),
    "beforeHash" VARCHAR(128),
    "afterHash" VARCHAR(128),
    "safeMetadata" JSONB,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_status_createdAt_idx" ON "users"("status", "createdAt");

-- CreateIndex
CREATE INDEX "accounts_userId_idx" ON "accounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_providerAccountId_key" ON "accounts"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_sessionTokenHash_key" ON "sessions"("sessionTokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_expiresAt_idx" ON "sessions"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_tokenHash_key" ON "verification_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "verification_tokens_identifier_expiresAt_idx" ON "verification_tokens"("identifier", "expiresAt");

-- CreateIndex
CREATE INDEX "verification_tokens_expiresAt_idx" ON "verification_tokens"("expiresAt");

-- CreateIndex
CREATE INDEX "projects_ownerId_updatedAt_idx" ON "projects"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "projects_ownerId_archivedAt_deletedAt_idx" ON "projects"("ownerId", "archivedAt", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "projects_ownerId_slug_key" ON "projects"("ownerId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "projects_id_ownerId_key" ON "projects"("id", "ownerId");

-- CreateIndex
CREATE INDEX "source_connections_ownerId_status_idx" ON "source_connections"("ownerId", "status");

-- CreateIndex
CREATE INDEX "source_connections_projectId_kind_status_idx" ON "source_connections"("projectId", "kind", "status");

-- CreateIndex
CREATE INDEX "source_connections_githubInstallationId_idx" ON "source_connections"("githubInstallationId");

-- CreateIndex
CREATE UNIQUE INDEX "source_connections_id_projectId_key" ON "source_connections"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "source_connections_projectId_kind_externalLocator_key" ON "source_connections"("projectId", "kind", "externalLocator");

-- CreateIndex
CREATE UNIQUE INDEX "verification_drafts_previousDraftId_key" ON "verification_drafts"("previousDraftId");

-- CreateIndex
CREATE INDEX "verification_drafts_projectId_isCurrent_updatedAt_idx" ON "verification_drafts"("projectId", "isCurrent", "updatedAt");

-- CreateIndex
CREATE INDEX "verification_drafts_projectId_actionableStage_status_idx" ON "verification_drafts"("projectId", "actionableStage", "status");

-- CreateIndex
CREATE UNIQUE INDEX "verification_drafts_id_projectId_key" ON "verification_drafts"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_drafts_projectId_version_key" ON "verification_drafts"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "verification_drafts_previousDraftId_projectId_key" ON "verification_drafts"("previousDraftId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "source_snapshots_previousSnapshotId_key" ON "source_snapshots"("previousSnapshotId");

-- CreateIndex
CREATE INDEX "source_snapshots_projectId_createdAt_idx" ON "source_snapshots"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "source_snapshots_sourceConnectionId_commitSha_idx" ON "source_snapshots"("sourceConnectionId", "commitSha");

-- CreateIndex
CREATE INDEX "source_snapshots_contentDigest_idx" ON "source_snapshots"("contentDigest");

-- CreateIndex
CREATE UNIQUE INDEX "source_snapshots_projectId_version_key" ON "source_snapshots"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "source_snapshots_id_projectId_key" ON "source_snapshots"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "source_snapshots_previousSnapshotId_projectId_key" ON "source_snapshots"("previousSnapshotId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "intent_contracts_previousContractId_key" ON "intent_contracts"("previousContractId");

-- CreateIndex
CREATE INDEX "intent_contracts_projectId_status_createdAt_idx" ON "intent_contracts"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "intent_contracts_sourceSnapshotId_status_idx" ON "intent_contracts"("sourceSnapshotId", "status");

-- CreateIndex
CREATE INDEX "intent_contracts_contentHash_idx" ON "intent_contracts"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "intent_contracts_projectId_version_key" ON "intent_contracts"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "intent_contracts_id_projectId_key" ON "intent_contracts"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "intent_contracts_id_projectId_sourceSnapshotId_key" ON "intent_contracts"("id", "projectId", "sourceSnapshotId");

-- CreateIndex
CREATE UNIQUE INDEX "intent_contracts_previousContractId_projectId_key" ON "intent_contracts"("previousContractId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_previousRequirementId_key" ON "requirements"("previousRequirementId");

-- CreateIndex
CREATE INDEX "requirements_contractId_disposition_origin_idx" ON "requirements"("contractId", "disposition", "origin");

-- CreateIndex
CREATE INDEX "requirements_previousRequirementId_idx" ON "requirements"("previousRequirementId");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_contractId_logicalKey_key" ON "requirements"("contractId", "logicalKey");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_contractId_ordinal_key" ON "requirements"("contractId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_id_projectId_key" ON "requirements"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_id_projectId_contractId_key" ON "requirements"("id", "projectId", "contractId");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_id_projectId_logicalKey_key" ON "requirements"("id", "projectId", "logicalKey");

-- CreateIndex
CREATE UNIQUE INDEX "requirements_previousRequirementId_projectId_logicalKey_key" ON "requirements"("previousRequirementId", "projectId", "logicalKey");

-- CreateIndex
CREATE UNIQUE INDEX "verification_plans_previousPlanId_key" ON "verification_plans"("previousPlanId");

-- CreateIndex
CREATE INDEX "verification_plans_projectId_status_createdAt_idx" ON "verification_plans"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "verification_plans_contractId_status_idx" ON "verification_plans"("contractId", "status");

-- CreateIndex
CREATE INDEX "verification_plans_sourceSnapshotId_idx" ON "verification_plans"("sourceSnapshotId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_plans_projectId_version_key" ON "verification_plans"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "verification_plans_id_projectId_key" ON "verification_plans"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_plans_id_projectId_sourceSnapshotId_contractId_key" ON "verification_plans"("id", "projectId", "sourceSnapshotId", "contractId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_plans_previousPlanId_projectId_key" ON "verification_plans"("previousPlanId", "projectId");

-- CreateIndex
CREATE INDEX "plan_requirements_requirementId_idx" ON "plan_requirements"("requirementId");

-- CreateIndex
CREATE UNIQUE INDEX "plan_requirements_planId_requirementId_key" ON "plan_requirements"("planId", "requirementId");

-- CreateIndex
CREATE UNIQUE INDEX "plan_requirements_planId_ordinal_key" ON "plan_requirements"("planId", "ordinal");

-- CreateIndex
CREATE INDEX "plan_issues_planId_severity_status_idx" ON "plan_issues"("planId", "severity", "status");

-- CreateIndex
CREATE INDEX "plan_issues_code_idx" ON "plan_issues"("code");

-- CreateIndex
CREATE UNIQUE INDEX "generated_test_sets_previousTestSetId_key" ON "generated_test_sets"("previousTestSetId");

-- CreateIndex
CREATE INDEX "generated_test_sets_planId_status_idx" ON "generated_test_sets"("planId", "status");

-- CreateIndex
CREATE INDEX "generated_test_sets_contractId_createdAt_idx" ON "generated_test_sets"("contractId", "createdAt");

-- CreateIndex
CREATE INDEX "generated_test_sets_sourceSnapshotId_idx" ON "generated_test_sets"("sourceSnapshotId");

-- CreateIndex
CREATE UNIQUE INDEX "generated_test_sets_projectId_version_key" ON "generated_test_sets"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "generated_test_sets_id_projectId_key" ON "generated_test_sets"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "generated_test_sets_id_projectId_sourceSnapshotId_contractI_key" ON "generated_test_sets"("id", "projectId", "sourceSnapshotId", "contractId", "planId");

-- CreateIndex
CREATE UNIQUE INDEX "generated_test_sets_previousTestSetId_projectId_key" ON "generated_test_sets"("previousTestSetId", "projectId");

-- CreateIndex
CREATE INDEX "generated_tests_testSetId_status_idx" ON "generated_tests"("testSetId", "status");

-- CreateIndex
CREATE INDEX "generated_tests_contentHash_idx" ON "generated_tests"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "generated_tests_id_projectId_key" ON "generated_tests"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "generated_tests_testSetId_path_key" ON "generated_tests"("testSetId", "path");

-- CreateIndex
CREATE INDEX "generated_test_requirements_requirementId_idx" ON "generated_test_requirements"("requirementId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_previousRunId_key" ON "verification_runs"("previousRunId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_orchestratorExecutionArn_key" ON "verification_runs"("orchestratorExecutionArn");

-- CreateIndex
CREATE INDEX "verification_runs_projectId_status_stage_createdAt_idx" ON "verification_runs"("projectId", "status", "stage", "createdAt");

-- CreateIndex
CREATE INDEX "verification_runs_sourceSnapshotId_createdAt_idx" ON "verification_runs"("sourceSnapshotId", "createdAt");

-- CreateIndex
CREATE INDEX "verification_runs_contractId_createdAt_idx" ON "verification_runs"("contractId", "createdAt");

-- CreateIndex
CREATE INDEX "verification_runs_reverificationOfRunId_idx" ON "verification_runs"("reverificationOfRunId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_projectId_version_key" ON "verification_runs"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_id_projectId_key" ON "verification_runs"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_id_projectId_contractId_key" ON "verification_runs"("id", "projectId", "contractId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_id_projectId_sourceSnapshotId_contractId_key" ON "verification_runs"("id", "projectId", "sourceSnapshotId", "contractId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_originFixAttemptId_reverificationAttempt_key" ON "verification_runs"("originFixAttemptId", "reverificationAttempt");

-- CreateIndex
CREATE UNIQUE INDEX "verification_runs_previousRunId_projectId_key" ON "verification_runs"("previousRunId", "projectId");

-- CreateIndex
CREATE INDEX "run_events_runId_createdAt_idx" ON "run_events"("runId", "createdAt");

-- CreateIndex
CREATE INDEX "run_events_requirementId_createdAt_idx" ON "run_events"("requirementId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "run_events_runId_sequence_key" ON "run_events"("runId", "sequence");

-- CreateIndex
CREATE INDEX "findings_runId_status_idx" ON "findings"("runId", "status");

-- CreateIndex
CREATE INDEX "findings_requirementId_createdAt_idx" ON "findings"("requirementId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "findings_runId_requirementId_key" ON "findings"("runId", "requirementId");

-- CreateIndex
CREATE UNIQUE INDEX "findings_id_projectId_key" ON "findings"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "findings_id_projectId_contractId_key" ON "findings"("id", "projectId", "contractId");

-- CreateIndex
CREATE INDEX "finding_evidence_findingId_kind_idx" ON "finding_evidence"("findingId", "kind");

-- CreateIndex
CREATE INDEX "finding_evidence_artifactId_idx" ON "finding_evidence"("artifactId");

-- CreateIndex
CREATE UNIQUE INDEX "fix_attempts_previousFixAttemptId_key" ON "fix_attempts"("previousFixAttemptId");

-- CreateIndex
CREATE INDEX "fix_attempts_projectId_status_createdAt_idx" ON "fix_attempts"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "fix_attempts_baseSnapshotId_idx" ON "fix_attempts"("baseSnapshotId");

-- CreateIndex
CREATE INDEX "fix_attempts_patchHash_idx" ON "fix_attempts"("patchHash");

-- CreateIndex
CREATE UNIQUE INDEX "fix_attempts_runId_version_key" ON "fix_attempts"("runId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "fix_attempts_id_projectId_key" ON "fix_attempts"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "fix_attempts_id_runId_key" ON "fix_attempts"("id", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "fix_attempts_previousFixAttemptId_runId_key" ON "fix_attempts"("previousFixAttemptId", "runId");

-- CreateIndex
CREATE INDEX "fix_attempt_requirements_requirementId_idx" ON "fix_attempt_requirements"("requirementId");

-- CreateIndex
CREATE INDEX "fix_attempt_requirements_findingId_idx" ON "fix_attempt_requirements"("findingId");

-- CreateIndex
CREATE UNIQUE INDEX "reports_previousReportId_key" ON "reports"("previousReportId");

-- CreateIndex
CREATE INDEX "reports_projectId_kind_createdAt_idx" ON "reports"("projectId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "reports_runId_createdAt_idx" ON "reports"("runId", "createdAt");

-- CreateIndex
CREATE INDEX "reports_contentHash_idx" ON "reports"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "reports_projectId_version_key" ON "reports"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "reports_id_projectId_key" ON "reports"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "reports_id_projectId_runId_key" ON "reports"("id", "projectId", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "reports_previousReportId_projectId_key" ON "reports"("previousReportId", "projectId");

-- CreateIndex
CREATE INDEX "report_decisions_reportId_createdAt_idx" ON "report_decisions"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "report_decisions_reviewerId_createdAt_idx" ON "report_decisions"("reviewerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "publications_previousPublicationId_key" ON "publications"("previousPublicationId");

-- CreateIndex
CREATE INDEX "publications_projectId_status_createdAt_idx" ON "publications"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "publications_reportId_createdAt_idx" ON "publications"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "publications_sourceConnectionId_remotePullRequestNumber_idx" ON "publications"("sourceConnectionId", "remotePullRequestNumber");

-- CreateIndex
CREATE UNIQUE INDEX "publications_projectId_version_key" ON "publications"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "publications_id_projectId_key" ON "publications"("id", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "publications_previousPublicationId_projectId_key" ON "publications"("previousPublicationId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "publications_sourceConnectionId_remotePullRequestId_key" ON "publications"("sourceConnectionId", "remotePullRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "artifacts_storageKey_key" ON "artifacts"("storageKey");

-- CreateIndex
CREATE INDEX "artifacts_projectId_kind_createdAt_idx" ON "artifacts"("projectId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "artifacts_contentHash_idx" ON "artifacts"("contentHash");

-- CreateIndex
CREATE INDEX "artifacts_retentionUntil_idx" ON "artifacts"("retentionUntil");

-- CreateIndex
CREATE INDEX "artifacts_expiresAt_idx" ON "artifacts"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "artifacts_id_projectId_key" ON "artifacts"("id", "projectId");

-- CreateIndex
CREATE INDEX "artifact_links_projectId_subjectType_subjectId_idx" ON "artifact_links"("projectId", "subjectType", "subjectId");

-- CreateIndex
CREATE INDEX "artifact_links_artifactId_idx" ON "artifact_links"("artifactId");

-- CreateIndex
CREATE UNIQUE INDEX "artifact_links_artifactId_subjectType_subjectId_purpose_key" ON "artifact_links"("artifactId", "subjectType", "subjectId", "purpose");

-- CreateIndex
CREATE INDEX "provenance_records_projectId_occurredAt_idx" ON "provenance_records"("projectId", "occurredAt");

-- CreateIndex
CREATE INDEX "provenance_records_runId_occurredAt_idx" ON "provenance_records"("runId", "occurredAt");

-- CreateIndex
CREATE INDEX "provenance_records_findingId_idx" ON "provenance_records"("findingId");

-- CreateIndex
CREATE INDEX "provenance_records_fixAttemptId_idx" ON "provenance_records"("fixAttemptId");

-- CreateIndex
CREATE INDEX "provenance_records_reportId_idx" ON "provenance_records"("reportId");

-- CreateIndex
CREATE INDEX "provenance_records_publicationId_idx" ON "provenance_records"("publicationId");

-- CreateIndex
CREATE INDEX "provenance_records_kind_occurredAt_idx" ON "provenance_records"("kind", "occurredAt");

-- CreateIndex
CREATE INDEX "idempotency_records_expiresAt_idx" ON "idempotency_records"("expiresAt");

-- CreateIndex
CREATE INDEX "idempotency_records_projectId_scope_createdAt_idx" ON "idempotency_records"("projectId", "scope", "createdAt");

-- CreateIndex
CREATE INDEX "idempotency_records_status_lockedAt_idx" ON "idempotency_records"("status", "lockedAt");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_userId_scope_key_key" ON "idempotency_records"("userId", "scope", "key");

-- CreateIndex
CREATE INDEX "audit_events_projectId_occurredAt_idx" ON "audit_events"("projectId", "occurredAt");

-- CreateIndex
CREATE INDEX "audit_events_actorUserId_occurredAt_idx" ON "audit_events"("actorUserId", "occurredAt");

-- CreateIndex
CREATE INDEX "audit_events_entityType_entityId_occurredAt_idx" ON "audit_events"("entityType", "entityId", "occurredAt");

-- CreateIndex
CREATE INDEX "audit_events_correlationId_idx" ON "audit_events"("correlationId");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_connections" ADD CONSTRAINT "source_connections_projectId_ownerId_fkey" FOREIGN KEY ("projectId", "ownerId") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_connections" ADD CONSTRAINT "source_connections_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_sourceConnectionId_projectId_fkey" FOREIGN KEY ("sourceConnectionId", "projectId") REFERENCES "source_connections"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_sourceSnapshotId_projectId_fkey" FOREIGN KEY ("sourceSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_contractId_projectId_fkey" FOREIGN KEY ("contractId", "projectId") REFERENCES "intent_contracts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_planId_projectId_fkey" FOREIGN KEY ("planId", "projectId") REFERENCES "verification_plans"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_currentRunId_projectId_fkey" FOREIGN KEY ("currentRunId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_drafts" ADD CONSTRAINT "verification_drafts_previousDraftId_projectId_fkey" FOREIGN KEY ("previousDraftId", "projectId") REFERENCES "verification_drafts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_sourceConnectionId_projectId_fkey" FOREIGN KEY ("sourceConnectionId", "projectId") REFERENCES "source_connections"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_previousSnapshotId_projectId_fkey" FOREIGN KEY ("previousSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_bundleArtifactId_projectId_fkey" FOREIGN KEY ("bundleArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intent_contracts" ADD CONSTRAINT "intent_contracts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intent_contracts" ADD CONSTRAINT "intent_contracts_sourceSnapshotId_projectId_fkey" FOREIGN KEY ("sourceSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intent_contracts" ADD CONSTRAINT "intent_contracts_previousContractId_projectId_fkey" FOREIGN KEY ("previousContractId", "projectId") REFERENCES "intent_contracts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intent_contracts" ADD CONSTRAINT "intent_contracts_contextArtifactId_projectId_fkey" FOREIGN KEY ("contextArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_contractId_projectId_fkey" FOREIGN KEY ("contractId", "projectId") REFERENCES "intent_contracts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_previousRequirementId_projectId_logicalKey_fkey" FOREIGN KEY ("previousRequirementId", "projectId", "logicalKey") REFERENCES "requirements"("id", "projectId", "logicalKey") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_projectId_reviewedById_fkey" FOREIGN KEY ("projectId", "reviewedById") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "verification_plans" ADD CONSTRAINT "verification_plans_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_plans" ADD CONSTRAINT "verification_plans_sourceSnapshotId_projectId_fkey" FOREIGN KEY ("sourceSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_plans" ADD CONSTRAINT "verification_plans_contractId_projectId_sourceSnapshotId_fkey" FOREIGN KEY ("contractId", "projectId", "sourceSnapshotId") REFERENCES "intent_contracts"("id", "projectId", "sourceSnapshotId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_plans" ADD CONSTRAINT "verification_plans_previousPlanId_projectId_fkey" FOREIGN KEY ("previousPlanId", "projectId") REFERENCES "verification_plans"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_plans" ADD CONSTRAINT "verification_plans_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_plans" ADD CONSTRAINT "verification_plans_projectId_approvedById_fkey" FOREIGN KEY ("projectId", "approvedById") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "plan_requirements" ADD CONSTRAINT "plan_requirements_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_requirements" ADD CONSTRAINT "plan_requirements_planId_projectId_fkey" FOREIGN KEY ("planId", "projectId") REFERENCES "verification_plans"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_requirements" ADD CONSTRAINT "plan_requirements_requirementId_projectId_fkey" FOREIGN KEY ("requirementId", "projectId") REFERENCES "requirements"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_issues" ADD CONSTRAINT "plan_issues_planId_fkey" FOREIGN KEY ("planId") REFERENCES "verification_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_sets" ADD CONSTRAINT "generated_test_sets_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_sets" ADD CONSTRAINT "generated_test_sets_sourceSnapshotId_projectId_fkey" FOREIGN KEY ("sourceSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_sets" ADD CONSTRAINT "generated_test_sets_contractId_projectId_sourceSnapshotId_fkey" FOREIGN KEY ("contractId", "projectId", "sourceSnapshotId") REFERENCES "intent_contracts"("id", "projectId", "sourceSnapshotId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_sets" ADD CONSTRAINT "generated_test_sets_planId_projectId_sourceSnapshotId_cont_fkey" FOREIGN KEY ("planId", "projectId", "sourceSnapshotId", "contractId") REFERENCES "verification_plans"("id", "projectId", "sourceSnapshotId", "contractId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_sets" ADD CONSTRAINT "generated_test_sets_previousTestSetId_projectId_fkey" FOREIGN KEY ("previousTestSetId", "projectId") REFERENCES "generated_test_sets"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_tests" ADD CONSTRAINT "generated_tests_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_tests" ADD CONSTRAINT "generated_tests_testSetId_projectId_fkey" FOREIGN KEY ("testSetId", "projectId") REFERENCES "generated_test_sets"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_tests" ADD CONSTRAINT "generated_tests_sourceArtifactId_projectId_fkey" FOREIGN KEY ("sourceArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_requirements" ADD CONSTRAINT "generated_test_requirements_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_requirements" ADD CONSTRAINT "generated_test_requirements_generatedTestId_projectId_fkey" FOREIGN KEY ("generatedTestId", "projectId") REFERENCES "generated_tests"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_test_requirements" ADD CONSTRAINT "generated_test_requirements_requirementId_projectId_fkey" FOREIGN KEY ("requirementId", "projectId") REFERENCES "requirements"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_sourceSnapshotId_projectId_fkey" FOREIGN KEY ("sourceSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_contractId_projectId_sourceSnapshotId_fkey" FOREIGN KEY ("contractId", "projectId", "sourceSnapshotId") REFERENCES "intent_contracts"("id", "projectId", "sourceSnapshotId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_planId_projectId_sourceSnapshotId_contra_fkey" FOREIGN KEY ("planId", "projectId", "sourceSnapshotId", "contractId") REFERENCES "verification_plans"("id", "projectId", "sourceSnapshotId", "contractId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_generatedTestSetId_projectId_sourceSnaps_fkey" FOREIGN KEY ("generatedTestSetId", "projectId", "sourceSnapshotId", "contractId", "planId") REFERENCES "generated_test_sets"("id", "projectId", "sourceSnapshotId", "contractId", "planId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_previousRunId_projectId_fkey" FOREIGN KEY ("previousRunId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_reverificationOfRunId_projectId_fkey" FOREIGN KEY ("reverificationOfRunId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_originFixAttemptId_projectId_fkey" FOREIGN KEY ("originFixAttemptId", "projectId") REFERENCES "fix_attempts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_projectId_cancelledById_fkey" FOREIGN KEY ("projectId", "cancelledById") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "run_events" ADD CONSTRAINT "run_events_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_events" ADD CONSTRAINT "run_events_runId_projectId_fkey" FOREIGN KEY ("runId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_events" ADD CONSTRAINT "run_events_requirementId_projectId_fkey" FOREIGN KEY ("requirementId", "projectId") REFERENCES "requirements"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_events" ADD CONSTRAINT "run_events_artifactId_projectId_fkey" FOREIGN KEY ("artifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_runId_projectId_contractId_fkey" FOREIGN KEY ("runId", "projectId", "contractId") REFERENCES "verification_runs"("id", "projectId", "contractId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_requirementId_projectId_contractId_fkey" FOREIGN KEY ("requirementId", "projectId", "contractId") REFERENCES "requirements"("id", "projectId", "contractId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding_evidence" ADD CONSTRAINT "finding_evidence_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding_evidence" ADD CONSTRAINT "finding_evidence_findingId_projectId_fkey" FOREIGN KEY ("findingId", "projectId") REFERENCES "findings"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding_evidence" ADD CONSTRAINT "finding_evidence_artifactId_projectId_fkey" FOREIGN KEY ("artifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_runId_projectId_fkey" FOREIGN KEY ("runId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_baseSnapshotId_projectId_fkey" FOREIGN KEY ("baseSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_previousFixAttemptId_runId_fkey" FOREIGN KEY ("previousFixAttemptId", "runId") REFERENCES "fix_attempts"("id", "runId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_projectId_approvedById_fkey" FOREIGN KEY ("projectId", "approvedById") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_patchArtifactId_projectId_fkey" FOREIGN KEY ("patchArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_diffArtifactId_projectId_fkey" FOREIGN KEY ("diffArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempt_requirements" ADD CONSTRAINT "fix_attempt_requirements_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempt_requirements" ADD CONSTRAINT "fix_attempt_requirements_fixAttemptId_projectId_fkey" FOREIGN KEY ("fixAttemptId", "projectId") REFERENCES "fix_attempts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempt_requirements" ADD CONSTRAINT "fix_attempt_requirements_requirementId_projectId_fkey" FOREIGN KEY ("requirementId", "projectId") REFERENCES "requirements"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fix_attempt_requirements" ADD CONSTRAINT "fix_attempt_requirements_findingId_projectId_fkey" FOREIGN KEY ("findingId", "projectId") REFERENCES "findings"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_runId_projectId_sourceSnapshotId_contractId_fkey" FOREIGN KEY ("runId", "projectId", "sourceSnapshotId", "contractId") REFERENCES "verification_runs"("id", "projectId", "sourceSnapshotId", "contractId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_sourceSnapshotId_projectId_fkey" FOREIGN KEY ("sourceSnapshotId", "projectId") REFERENCES "source_snapshots"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_contractId_projectId_sourceSnapshotId_fkey" FOREIGN KEY ("contractId", "projectId", "sourceSnapshotId") REFERENCES "intent_contracts"("id", "projectId", "sourceSnapshotId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_fixAttemptId_projectId_fkey" FOREIGN KEY ("fixAttemptId", "projectId") REFERENCES "fix_attempts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_previousReportId_projectId_fkey" FOREIGN KEY ("previousReportId", "projectId") REFERENCES "reports"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_htmlArtifactId_projectId_fkey" FOREIGN KEY ("htmlArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_pdfArtifactId_projectId_fkey" FOREIGN KEY ("pdfArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_jsonArtifactId_projectId_fkey" FOREIGN KEY ("jsonArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_decisions" ADD CONSTRAINT "report_decisions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_decisions" ADD CONSTRAINT "report_decisions_reportId_projectId_fkey" FOREIGN KEY ("reportId", "projectId") REFERENCES "reports"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_decisions" ADD CONSTRAINT "report_decisions_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_decisions" ADD CONSTRAINT "report_decisions_projectId_reviewerId_fkey" FOREIGN KEY ("projectId", "reviewerId") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_reportId_projectId_runId_fkey" FOREIGN KEY ("reportId", "projectId", "runId") REFERENCES "reports"("id", "projectId", "runId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_runId_projectId_fkey" FOREIGN KEY ("runId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_driftReverifiedRunId_projectId_fkey" FOREIGN KEY ("driftReverifiedRunId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_sourceConnectionId_projectId_fkey" FOREIGN KEY ("sourceConnectionId", "projectId") REFERENCES "source_connections"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_previousPublicationId_projectId_fkey" FOREIGN KEY ("previousPublicationId", "projectId") REFERENCES "publications"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publications" ADD CONSTRAINT "publications_projectId_requestedById_fkey" FOREIGN KEY ("projectId", "requestedById") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artifact_links" ADD CONSTRAINT "artifact_links_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artifact_links" ADD CONSTRAINT "artifact_links_artifactId_projectId_fkey" FOREIGN KEY ("artifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_runId_projectId_fkey" FOREIGN KEY ("runId", "projectId") REFERENCES "verification_runs"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_findingId_projectId_fkey" FOREIGN KEY ("findingId", "projectId") REFERENCES "findings"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_fixAttemptId_projectId_fkey" FOREIGN KEY ("fixAttemptId", "projectId") REFERENCES "fix_attempts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_reportId_projectId_fkey" FOREIGN KEY ("reportId", "projectId") REFERENCES "reports"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_publicationId_projectId_fkey" FOREIGN KEY ("publicationId", "projectId") REFERENCES "publications"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provenance_records" ADD CONSTRAINT "provenance_records_normalizedLogArtifactId_projectId_fkey" FOREIGN KEY ("normalizedLogArtifactId", "projectId") REFERENCES "artifacts"("id", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_projectId_userId_fkey" FOREIGN KEY ("projectId", "userId") REFERENCES "projects"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_idempotencyRecordId_fkey" FOREIGN KEY ("idempotencyRecordId") REFERENCES "idempotency_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Product invariants that Prisma cannot express --------------------------------

ALTER TABLE "verification_drafts"
  ADD CONSTRAINT "verification_drafts_state_check" CHECK (
    "version" > 0
    AND "revision" >= 0
    AND "autosaveRevision" >= 0
    AND "autosaveRevision" <= "revision"
    AND ("resolveState" <> 'skipped' OR "actionableStage" = 'report')
    AND ("resolveState" <> 'needs_attention' OR "actionableStage" = 'resolve')
  );

CREATE UNIQUE INDEX "verification_drafts_one_current"
  ON "verification_drafts" ("projectId")
  WHERE "isCurrent" = true;

ALTER TABLE "source_connections"
  ADD CONSTRAINT "source_connections_kind_check" CHECK (
    "externalLocator" IS NOT NULL
    AND (
      (
        "kind" = 'github'
        AND "githubInstallationId" IS NOT NULL
        AND "githubOwner" IS NOT NULL
        AND "githubRepository" IS NOT NULL
        AND "defaultBranch" IS NOT NULL
      )
      OR
      (
        "kind" IN ('zip', 'demo')
        AND "githubInstallationId" IS NULL
        AND "githubOwner" IS NULL
        AND "githubRepository" IS NULL
        AND "defaultBranch" IS NULL
      )
    )
  );

ALTER TABLE "source_snapshots"
  ADD CONSTRAINT "source_snapshots_kind_check" CHECK (
    "sourceConnectionId" IS NOT NULL
    AND "bundleArtifactId" IS NOT NULL
    AND "retentionUntil" IS NOT NULL
    AND "retentionUntil" = "createdAt" + INTERVAL '7 days'
    AND (
      (
        "kind" = 'github'
        AND "branch" IS NOT NULL
        AND "commitSha" IS NOT NULL
      )
      OR
      (
        "kind" IN ('zip', 'demo')
        AND "branch" IS NULL
        AND "commitSha" IS NULL
      )
    )
  );

ALTER TABLE "verification_runs"
  ADD CONSTRAINT "verification_runs_results_check" CHECK (
    "version" > 0
    AND "revision" >= 0
    AND (
      ("coverageNumerator" IS NULL AND "coverageDenominator" IS NULL)
      OR
      (
        "coverageNumerator" >= 0
        AND "coverageDenominator" >= 0
        AND "coverageNumerator" <= "coverageDenominator"
      )
    )
    AND ("existingTestsPassed" IS NULL OR "existingTestsPassed" >= 0)
    AND ("existingTestsTotal" IS NULL OR "existingTestsTotal" >= 0)
    AND ("existingTestsPassed" IS NULL OR "existingTestsTotal" IS NULL OR "existingTestsPassed" <= "existingTestsTotal")
    AND ("generatedTestsPassed" IS NULL OR "generatedTestsPassed" >= 0)
    AND ("generatedTestsTotal" IS NULL OR "generatedTestsTotal" >= 0)
    AND ("generatedTestsPassed" IS NULL OR "generatedTestsTotal" IS NULL OR "generatedTestsPassed" <= "generatedTestsTotal")
    AND (
      ("originFixAttemptId" IS NULL AND "reverificationAttempt" IS NULL)
      OR
      ("originFixAttemptId" IS NOT NULL AND "reverificationAttempt" > 0)
    )
    AND (
      "status" NOT IN ('succeeded', 'failed', 'cancelled')
      OR (
        "coverageNumerator" IS NOT NULL
        AND "coverageDenominator" IS NOT NULL
        AND "coverageBasisHash" IS NOT NULL
        AND "regressionChecksPassed" IS NOT NULL
      )
    )
  );

ALTER TABLE "reports"
  ADD CONSTRAINT "reports_coverage_check" CHECK (
    "version" > 0
    AND "coverageDenominator" >= 0
    AND "coverageNumerator" >= 0
    AND "coverageNumerator" <= "coverageDenominator"
  ),
  ADD CONSTRAINT "reports_verified_evidence_check" CHECK (
    "htmlArtifactId" IS NOT NULL
    AND "pdfArtifactId" IS NOT NULL
    AND "jsonArtifactId" IS NOT NULL
    AND "signatureKeyId" IS NOT NULL
    AND "signature" IS NOT NULL
    AND length("signature") > 0
    AND (
      "kind" = 'partial'
      OR (
        "kind" = 'verified'
        AND "coverageDenominator" > 0
        AND "coverageNumerator" = "coverageDenominator"
        AND "regressionChecksPassed" = true
      )
    )
  );

ALTER TABLE "publications"
  ADD CONSTRAINT "publications_state_check" CHECK (
    "version" > 0
    AND "revision" >= 0
    AND (
      "status" <> 'drifted'
      OR (
        "driftDetectedAt" IS NOT NULL
        AND "checkedBaseSha" IS NOT NULL
        AND "checkedBaseSha" <> "expectedBaseSha"
      )
    )
    AND (
      "status" <> 'succeeded'
      OR (
        "checkedBaseSha" IS NOT NULL
        AND "remotePullRequestId" IS NOT NULL
        AND "remotePullRequestNumber" IS NOT NULL
        AND "remoteUrl" IS NOT NULL
        AND "completedAt" IS NOT NULL
      )
    )
  );

ALTER TABLE "artifacts"
  ADD CONSTRAINT "artifacts_retention_check" CHECK (
    "byteSize" >= 0
    AND "revision" >= 0
    AND ("retentionUntil" IS NULL OR "retentionUntil" >= "createdAt")
    AND ("expiresAt" IS NULL OR "retentionUntil" IS NULL OR "expiresAt" >= "retentionUntil")
    AND ("deletedAt" IS NULL OR "retentionUntil" IS NULL OR "deletedAt" >= "retentionUntil")
    AND (
      "kind" NOT IN ('source_bundle', 'supporting_context', 'raw_log', 'normalized_log', 'dependency_bundle', 'project_map')
      OR (
        "retentionUntil" IS NOT NULL
        AND "retentionUntil" = "createdAt" + INTERVAL '7 days'
      )
    )
    AND (
      "kind" NOT IN ('generated_test', 'patch', 'diff', 'report_html', 'report_pdf', 'report_json', 'evidence_bundle')
      OR (
        "retentionUntil" IS NOT NULL
        AND "retentionUntil" = "createdAt" + INTERVAL '90 days'
      )
    )
  );

ALTER TABLE "users" ADD CONSTRAINT "users_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "projects" ADD CONSTRAINT "projects_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "source_connections" ADD CONSTRAINT "source_connections_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "fix_attempts" ADD CONSTRAINT "fix_attempts_revision_nonnegative" CHECK ("revision" >= 0);
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_revision_nonnegative" CHECK ("revision" >= 0);

CREATE OR REPLACE FUNCTION "enforce_revision_increment"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."revision" <> OLD."revision" + 1 THEN
    RAISE EXCEPTION 'optimistic-lock revision must increment by exactly one on %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
      USING ERRCODE = '40001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "users_revision_guard" BEFORE UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "accounts_revision_guard" BEFORE UPDATE ON "accounts" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "sessions_revision_guard" BEFORE UPDATE ON "sessions" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "verification_tokens_revision_guard" BEFORE UPDATE ON "verification_tokens" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "projects_revision_guard" BEFORE UPDATE ON "projects" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "source_connections_revision_guard" BEFORE UPDATE ON "source_connections" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "verification_drafts_revision_guard" BEFORE UPDATE ON "verification_drafts" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "verification_runs_revision_guard" BEFORE UPDATE ON "verification_runs" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "fix_attempts_revision_guard" BEFORE UPDATE ON "fix_attempts" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "publications_revision_guard" BEFORE UPDATE ON "publications" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "artifacts_revision_guard" BEFORE UPDATE ON "artifacts" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();
CREATE TRIGGER "idempotency_records_revision_guard" BEFORE UPDATE ON "idempotency_records" FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();

CREATE OR REPLACE FUNCTION "protect_source_connection_identity"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" <> OLD."id"
    OR NEW."projectId" <> OLD."projectId"
    OR NEW."ownerId" <> OLD."ownerId"
    OR NEW."kind" <> OLD."kind"
    OR NEW."externalLocator" IS DISTINCT FROM OLD."externalLocator" THEN
    RAISE EXCEPTION 'source connection identity is immutable; create a new connection instead'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "source_connections_identity_guard"
  BEFORE UPDATE ON "source_connections"
  FOR EACH ROW EXECUTE FUNCTION "protect_source_connection_identity"();

CREATE OR REPLACE FUNCTION "protect_run_basis"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" <> OLD."id"
    OR NEW."projectId" <> OLD."projectId"
    OR NEW."sourceSnapshotId" <> OLD."sourceSnapshotId"
    OR NEW."contractId" <> OLD."contractId"
    OR NEW."planId" <> OLD."planId"
    OR NEW."generatedTestSetId" IS DISTINCT FROM OLD."generatedTestSetId"
    OR NEW."previousRunId" IS DISTINCT FROM OLD."previousRunId"
    OR NEW."reverificationOfRunId" IS DISTINCT FROM OLD."reverificationOfRunId"
    OR NEW."originFixAttemptId" IS DISTINCT FROM OLD."originFixAttemptId"
    OR NEW."reverificationAttempt" IS DISTINCT FROM OLD."reverificationAttempt"
    OR NEW."version" <> OLD."version" THEN
    RAISE EXCEPTION 'verification run inputs and lineage are immutable'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "verification_runs_basis_guard"
  BEFORE UPDATE ON "verification_runs"
  FOR EACH ROW EXECUTE FUNCTION "protect_run_basis"();

CREATE OR REPLACE FUNCTION "freeze_terminal_run_evidence"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."status" IN ('succeeded', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'terminal verification run evidence is immutable; create a new run version instead'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "verification_runs_terminal_evidence_freeze"
  BEFORE UPDATE ON "verification_runs"
  FOR EACH ROW EXECUTE FUNCTION "freeze_terminal_run_evidence"();

CREATE OR REPLACE FUNCTION "protect_fix_basis"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" <> OLD."id"
    OR NEW."projectId" <> OLD."projectId"
    OR NEW."runId" <> OLD."runId"
    OR NEW."baseSnapshotId" <> OLD."baseSnapshotId"
    OR NEW."previousFixAttemptId" IS DISTINCT FROM OLD."previousFixAttemptId"
    OR NEW."version" <> OLD."version"
    OR NEW."mode" <> OLD."mode"
    OR NEW."proposal" IS DISTINCT FROM OLD."proposal"
    OR NEW."affectedFiles" IS DISTINCT FROM OLD."affectedFiles"
    OR NEW."modelName" IS DISTINCT FROM OLD."modelName"
    OR NEW."modelVersion" IS DISTINCT FROM OLD."modelVersion"
    OR NEW."promptName" IS DISTINCT FROM OLD."promptName"
    OR NEW."promptVersion" IS DISTINCT FROM OLD."promptVersion"
    OR (OLD."patchArtifactId" IS NOT NULL AND NEW."patchArtifactId" IS DISTINCT FROM OLD."patchArtifactId")
    OR (OLD."diffArtifactId" IS NOT NULL AND NEW."diffArtifactId" IS DISTINCT FROM OLD."diffArtifactId")
    OR (OLD."patchHash" IS NOT NULL AND NEW."patchHash" IS DISTINCT FROM OLD."patchHash") THEN
    RAISE EXCEPTION 'fix proposal basis is immutable; create a new fix version instead'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "fix_attempts_basis_guard"
  BEFORE UPDATE ON "fix_attempts"
  FOR EACH ROW EXECUTE FUNCTION "protect_fix_basis"();

CREATE OR REPLACE FUNCTION "protect_publication_basis"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" <> OLD."id"
    OR NEW."projectId" <> OLD."projectId"
    OR NEW."reportId" <> OLD."reportId"
    OR NEW."runId" <> OLD."runId"
    OR NEW."sourceConnectionId" <> OLD."sourceConnectionId"
    OR NEW."previousPublicationId" IS DISTINCT FROM OLD."previousPublicationId"
    OR NEW."requestedById" <> OLD."requestedById"
    OR NEW."version" <> OLD."version"
    OR NEW."kind" <> OLD."kind"
    OR NEW."baseBranch" <> OLD."baseBranch"
    OR NEW."expectedBaseSha" <> OLD."expectedBaseSha"
    OR NEW."verifiedCommitSha" <> OLD."verifiedCommitSha"
    OR NEW."proposedBranch" <> OLD."proposedBranch"
    OR NEW."title" <> OLD."title"
    OR NEW."bodyHash" <> OLD."bodyHash"
    OR (OLD."driftReverifiedRunId" IS NOT NULL AND NEW."driftReverifiedRunId" IS DISTINCT FROM OLD."driftReverifiedRunId") THEN
    RAISE EXCEPTION 'publication basis is immutable; create a new publication version instead'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "publications_basis_guard"
  BEFORE UPDATE ON "publications"
  FOR EACH ROW EXECUTE FUNCTION "protect_publication_basis"();

CREATE OR REPLACE FUNCTION "freeze_successful_publication"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."status" = 'succeeded' THEN
    RAISE EXCEPTION 'successful publication remote identity and verification basis are immutable'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "publications_successful_freeze"
  BEFORE UPDATE ON "publications"
  FOR EACH ROW EXECUTE FUNCTION "freeze_successful_publication"();

CREATE OR REPLACE FUNCTION "protect_artifact_content"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" <> OLD."id"
    OR NEW."projectId" <> OLD."projectId"
    OR NEW."kind" <> OLD."kind"
    OR NEW."storageProvider" <> OLD."storageProvider"
    OR NEW."storageBucket" <> OLD."storageBucket"
    OR NEW."storageRegion" <> OLD."storageRegion"
    OR NEW."storageKey" <> OLD."storageKey"
    OR NEW."contentType" <> OLD."contentType"
    OR NEW."contentHash" <> OLD."contentHash"
    OR NEW."byteSize" <> OLD."byteSize"
    OR NEW."encryptionKeyRef" IS DISTINCT FROM OLD."encryptionKeyRef" THEN
    RAISE EXCEPTION 'artifact content identity is immutable'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "artifacts_content_guard"
  BEFORE UPDATE ON "artifacts"
  FOR EACH ROW EXECUTE FUNCTION "protect_artifact_content"();

-- A predecessor must be in the same composite aggregate (enforced by FKs), must
-- be the immediately preceding version, and can have only one successor
-- (enforced by generated unique indexes).
CREATE OR REPLACE FUNCTION "enforce_version_predecessor"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  previous_id text;
  previous_version integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."id" <> OLD."id"
      OR NEW."projectId" <> OLD."projectId"
      OR NEW."version" <> OLD."version"
      OR (to_jsonb(NEW) ->> TG_ARGV[0]) IS DISTINCT FROM (to_jsonb(OLD) ->> TG_ARGV[0]) THEN
      RAISE EXCEPTION 'version identity and predecessor are immutable for %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;

  previous_id := to_jsonb(NEW) ->> TG_ARGV[0];
  IF previous_id IS NULL THEN
    IF NEW."version" <> 1 THEN
      RAISE EXCEPTION 'root version must be 1 for %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF previous_id = NEW."id" THEN
    RAISE EXCEPTION 'version predecessor cannot reference itself for %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
      USING ERRCODE = '23514';
  END IF;

  EXECUTE format('SELECT "version" FROM %I WHERE "id" = $1', TG_TABLE_NAME)
    INTO previous_version
    USING previous_id;

  IF previous_version IS NULL OR NEW."version" <> previous_version + 1 THEN
    RAISE EXCEPTION 'version must immediately follow its predecessor for %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "verification_drafts_version_predecessor_not_self" BEFORE INSERT OR UPDATE ON "verification_drafts" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousDraftId');
CREATE TRIGGER "source_snapshots_version_predecessor_not_self" BEFORE INSERT ON "source_snapshots" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousSnapshotId');
CREATE TRIGGER "intent_contracts_version_predecessor_not_self" BEFORE INSERT ON "intent_contracts" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousContractId');
CREATE TRIGGER "verification_plans_version_predecessor_not_self" BEFORE INSERT ON "verification_plans" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousPlanId');
CREATE TRIGGER "generated_test_sets_version_predecessor_not_self" BEFORE INSERT ON "generated_test_sets" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousTestSetId');
CREATE TRIGGER "verification_runs_version_predecessor_not_self" BEFORE INSERT OR UPDATE ON "verification_runs" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousRunId');
CREATE TRIGGER "fix_attempts_version_predecessor_not_self" BEFORE INSERT OR UPDATE ON "fix_attempts" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousFixAttemptId');
CREATE TRIGGER "reports_version_predecessor_not_self" BEFORE INSERT ON "reports" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousReportId');
CREATE TRIGGER "publications_version_predecessor_not_self" BEFORE INSERT OR UPDATE ON "publications" FOR EACH ROW EXECUTE FUNCTION "enforce_version_predecessor"('previousPublicationId');

ALTER TABLE "requirements"
  ADD CONSTRAINT "requirements_version_predecessor_not_self" CHECK (
    "previousRequirementId" IS NULL OR "previousRequirementId" <> "id"
  );

CREATE OR REPLACE FUNCTION "enforce_source_snapshot_connection"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  connection_kind "SourceKind";
  bundle_kind "ArtifactKind";
BEGIN
  SELECT "kind" INTO connection_kind
  FROM "source_connections"
  WHERE "id" = NEW."sourceConnectionId" AND "projectId" = NEW."projectId";

  IF connection_kind IS NULL OR connection_kind <> NEW."kind" THEN
    RAISE EXCEPTION 'source snapshot kind/project must match its source connection'
      USING ERRCODE = '23514';
  END IF;

  SELECT "kind" INTO bundle_kind
  FROM "artifacts"
  WHERE "id" = NEW."bundleArtifactId" AND "projectId" = NEW."projectId";

  IF bundle_kind IS DISTINCT FROM 'source_bundle' THEN
    RAISE EXCEPTION 'source snapshot bundle must be a project-scoped source_bundle artifact'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "source_snapshots_connection_guard"
  BEFORE INSERT ON "source_snapshots"
  FOR EACH ROW EXECUTE FUNCTION "enforce_source_snapshot_connection"();

CREATE OR REPLACE FUNCTION "enforce_fix_reverification"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  fix_run_id text;
  fix_status "FixAttemptStatus";
  expected_attempt integer;
BEGIN
  IF NEW."originFixAttemptId" IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT "runId", "status" INTO fix_run_id, fix_status
  FROM "fix_attempts"
  WHERE "id" = NEW."originFixAttemptId" AND "projectId" = NEW."projectId"
  FOR UPDATE;

  IF fix_run_id IS NULL
    OR NEW."reverificationOfRunId" IS DISTINCT FROM fix_run_id
    OR fix_status NOT IN ('applied', 'reverifying', 'succeeded') THEN
    RAISE EXCEPTION 'reverification must directly reference an applied fix and its original run'
      USING ERRCODE = '23514';
  END IF;

  SELECT coalesce(max("reverificationAttempt"), 0) + 1 INTO expected_attempt
  FROM "verification_runs"
  WHERE "originFixAttemptId" = NEW."originFixAttemptId";

  IF NEW."reverificationAttempt" IS DISTINCT FROM expected_attempt THEN
    RAISE EXCEPTION 'reverification attempts must be sequential per fix; expected %', expected_attempt
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "verification_runs_fix_reverification_guard"
  BEFORE INSERT ON "verification_runs"
  FOR EACH ROW EXECUTE FUNCTION "enforce_fix_reverification"();

CREATE OR REPLACE FUNCTION "enforce_fix_base_snapshot"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  run_snapshot_id text;
BEGIN
  SELECT "sourceSnapshotId" INTO run_snapshot_id
  FROM "verification_runs"
  WHERE "id" = NEW."runId" AND "projectId" = NEW."projectId";

  IF run_snapshot_id IS NULL OR run_snapshot_id <> NEW."baseSnapshotId" THEN
    RAISE EXCEPTION 'fix base snapshot must equal the immutable source snapshot of its run'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "fix_attempts_base_snapshot_guard"
  BEFORE INSERT ON "fix_attempts"
  FOR EACH ROW EXECUTE FUNCTION "enforce_fix_base_snapshot"();

CREATE OR REPLACE FUNCTION "enforce_artifact_link_subject_project"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_table text;
  subject_exists boolean;
BEGIN
  target_table := CASE NEW."subjectType"
    WHEN 'source_snapshot' THEN 'source_snapshots'
    WHEN 'intent_contract' THEN 'intent_contracts'
    WHEN 'verification_plan' THEN 'verification_plans'
    WHEN 'generated_test_set' THEN 'generated_test_sets'
    WHEN 'generated_test' THEN 'generated_tests'
    WHEN 'verification_run' THEN 'verification_runs'
    WHEN 'run_event' THEN 'run_events'
    WHEN 'finding' THEN 'findings'
    WHEN 'fix_attempt' THEN 'fix_attempts'
    WHEN 'report' THEN 'reports'
    WHEN 'publication' THEN 'publications'
    WHEN 'provenance' THEN 'provenance_records'
  END;

  EXECUTE format(
    'SELECT EXISTS (SELECT 1 FROM %I WHERE "id"::text = $1 AND "projectId" = $2)',
    target_table
  ) INTO subject_exists USING NEW."subjectId", NEW."projectId";

  IF NOT subject_exists THEN
    RAISE EXCEPTION 'artifact link subject must exist in the same project'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "artifact_links_project_guard"
  BEFORE INSERT ON "artifact_links"
  FOR EACH ROW EXECUTE FUNCTION "enforce_artifact_link_subject_project"();

CREATE OR REPLACE FUNCTION "enforce_finding_contract_coverage"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  run_contract_status "ContractStatus";
  requirement_disposition "RequirementDisposition";
BEGIN
  SELECT contract."status", requirement."disposition"
    INTO run_contract_status, requirement_disposition
  FROM "verification_runs" AS run
  JOIN "intent_contracts" AS contract
    ON contract."id" = run."contractId"
   AND contract."projectId" = run."projectId"
  JOIN "requirements" AS requirement
    ON requirement."id" = NEW."requirementId"
   AND requirement."projectId" = run."projectId"
   AND requirement."contractId" = run."contractId"
  WHERE run."id" = NEW."runId"
    AND run."projectId" = NEW."projectId"
    AND run."contractId" = NEW."contractId";

  IF run_contract_status IS DISTINCT FROM 'confirmed' OR requirement_disposition IS NULL THEN
    RAISE EXCEPTION 'finding must belong to the confirmed contract pinned by its run'
      USING ERRCODE = '23514';
  END IF;

  IF requirement_disposition = 'in_scope' THEN
    IF NEW."isCoverageEligible" IS DISTINCT FROM true OR NEW."status" = 'out_of_scope' THEN
      RAISE EXCEPTION 'confirmed in-scope requirements must produce coverage-eligible results'
        USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."isCoverageEligible" IS DISTINCT FROM false OR NEW."status" <> 'out_of_scope' THEN
    RAISE EXCEPTION 'requirements outside confirmed scope cannot enter the coverage denominator'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "findings_contract_coverage_guard"
  BEFORE INSERT ON "findings"
  FOR EACH ROW EXECUTE FUNCTION "enforce_finding_contract_coverage"();

CREATE OR REPLACE FUNCTION "enforce_verified_report"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  run_row "verification_runs"%ROWTYPE;
  run_contract_status "ContractStatus";
  confirmed_in_scope_count integer;
  in_scope_result_count integer;
  verified_count integer;
  html_kind "ArtifactKind";
  pdf_kind "ArtifactKind";
  json_kind "ArtifactKind";
BEGIN
  SELECT * INTO run_row
  FROM "verification_runs"
  WHERE "id" = NEW."runId" AND "projectId" = NEW."projectId";

  SELECT "status" INTO run_contract_status
  FROM "intent_contracts"
  WHERE "id" = run_row."contractId" AND "projectId" = NEW."projectId";

  IF run_row."status" NOT IN ('succeeded', 'failed', 'cancelled')
    OR run_row."coverageNumerator" IS DISTINCT FROM NEW."coverageNumerator"
    OR run_row."coverageDenominator" IS DISTINCT FROM NEW."coverageDenominator"
    OR run_row."coverageBasisHash" IS DISTINCT FROM NEW."coverageBasisHash"
    OR run_row."regressionChecksPassed" IS DISTINCT FROM NEW."regressionChecksPassed" THEN
    RAISE EXCEPTION 'report coverage and regression result must match its terminal run'
      USING ERRCODE = '23514';
  END IF;

  IF run_contract_status IS DISTINCT FROM 'confirmed' THEN
    RAISE EXCEPTION 'reports require a confirmed run contract'
      USING ERRCODE = '23514';
  END IF;

  SELECT count(*) INTO confirmed_in_scope_count
  FROM "requirements"
  WHERE "projectId" = NEW."projectId"
    AND "contractId" = run_row."contractId"
    AND "disposition" = 'in_scope';

  SELECT count(*),
         count(*) FILTER (WHERE finding."status" = 'verified')
    INTO in_scope_result_count, verified_count
  FROM "findings" AS finding
  JOIN "requirements" AS requirement
    ON requirement."id" = finding."requirementId"
   AND requirement."projectId" = finding."projectId"
   AND requirement."contractId" = finding."contractId"
  WHERE finding."runId" = NEW."runId"
    AND finding."projectId" = NEW."projectId"
    AND finding."contractId" = run_row."contractId"
    AND requirement."disposition" = 'in_scope';

  IF in_scope_result_count <> confirmed_in_scope_count
    OR NEW."coverageDenominator" <> confirmed_in_scope_count
    OR NEW."coverageNumerator" <> verified_count THEN
    RAISE EXCEPTION 'report coverage requires exactly one persisted result for every confirmed in-scope requirement'
      USING ERRCODE = '23514';
  END IF;

  IF NEW."kind" = 'verified' AND verified_count <> confirmed_in_scope_count THEN
    RAISE EXCEPTION 'verified report requires every coverage-eligible finding to be verified'
      USING ERRCODE = '23514';
  END IF;

  IF NEW."kind" = 'verified' AND (
    run_row."status" <> 'succeeded'
    OR run_row."regressionChecksPassed" IS DISTINCT FROM true
  ) THEN
    RAISE EXCEPTION 'verified report requires a successful regression-free run'
      USING ERRCODE = '23514';
  END IF;

  SELECT "kind" INTO html_kind FROM "artifacts" WHERE "id" = NEW."htmlArtifactId" AND "projectId" = NEW."projectId";
  SELECT "kind" INTO pdf_kind FROM "artifacts" WHERE "id" = NEW."pdfArtifactId" AND "projectId" = NEW."projectId";
  SELECT "kind" INTO json_kind FROM "artifacts" WHERE "id" = NEW."jsonArtifactId" AND "projectId" = NEW."projectId";

  IF html_kind IS DISTINCT FROM 'report_html'
    OR pdf_kind IS DISTINCT FROM 'report_pdf'
    OR json_kind IS DISTINCT FROM 'report_json' THEN
    RAISE EXCEPTION 'report artifact references must use the matching report artifact kinds'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "reports_verified_guard"
  BEFORE INSERT ON "reports"
  FOR EACH ROW EXECUTE FUNCTION "enforce_verified_report"();

CREATE OR REPLACE FUNCTION "enforce_publication_source_basis"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  source_kind "SourceKind";
  run_snapshot_commit varchar(64);
  run_source_connection_id text;
  original_run_id text;
  original_snapshot_commit varchar(64);
  original_source_connection_id text;
BEGIN
  SELECT source_connection."kind",
         snapshot."commitSha",
         snapshot."sourceConnectionId",
         run."reverificationOfRunId"
    INTO source_kind, run_snapshot_commit, run_source_connection_id, original_run_id
  FROM "verification_runs" AS run
  JOIN "source_snapshots" AS snapshot
    ON snapshot."id" = run."sourceSnapshotId"
   AND snapshot."projectId" = run."projectId"
  JOIN "source_connections" AS source_connection
    ON source_connection."id" = snapshot."sourceConnectionId"
   AND source_connection."projectId" = snapshot."projectId"
  WHERE run."id" = NEW."runId"
    AND run."projectId" = NEW."projectId";

  IF source_kind IS DISTINCT FROM 'github'
    OR NEW."sourceConnectionId" IS DISTINCT FROM run_source_connection_id THEN
    RAISE EXCEPTION 'publication must use the GitHub connection pinned by its run snapshot'
      USING ERRCODE = '23514';
  END IF;

  IF original_run_id IS NULL THEN
    original_snapshot_commit := run_snapshot_commit;
    original_source_connection_id := run_source_connection_id;
  ELSE
    SELECT snapshot."commitSha", snapshot."sourceConnectionId"
      INTO original_snapshot_commit, original_source_connection_id
    FROM "verification_runs" AS original_run
    JOIN "source_snapshots" AS snapshot
      ON snapshot."id" = original_run."sourceSnapshotId"
     AND snapshot."projectId" = original_run."projectId"
    WHERE original_run."id" = original_run_id
      AND original_run."projectId" = NEW."projectId";
  END IF;

  IF original_snapshot_commit IS NULL
    OR original_source_connection_id IS DISTINCT FROM run_source_connection_id
    OR NEW."expectedBaseSha" IS DISTINCT FROM original_snapshot_commit THEN
    RAISE EXCEPTION 'publication expected base must match the original snapshot commit and connection'
      USING ERRCODE = '23514';
  END IF;

  IF NEW."checkedBaseSha" IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW."checkedBaseSha" IS DISTINCT FROM run_snapshot_commit THEN
    RAISE EXCEPTION 'publication checked base must match the current run snapshot commit'
      USING ERRCODE = '23514';
  END IF;

  IF NEW."checkedBaseSha" = NEW."expectedBaseSha" THEN
    IF NEW."driftReverifiedRunId" IS NOT NULL THEN
      RAISE EXCEPTION 'no-drift publication cannot claim a drift reverification run'
        USING ERRCODE = '23514';
    END IF;
  ELSIF original_run_id IS NULL
    OR NEW."driftReverifiedRunId" IS DISTINCT FROM NEW."runId" THEN
    RAISE EXCEPTION 'drift publication must use a direct reverification pinned to the checked commit'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "publications_source_basis_guard"
  BEFORE INSERT OR UPDATE ON "publications"
  FOR EACH ROW EXECUTE FUNCTION "enforce_publication_source_basis"();

CREATE OR REPLACE FUNCTION "enforce_verified_publication"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  report_row "reports"%ROWTYPE;
  run_row "verification_runs"%ROWTYPE;
  snapshot_commit varchar(64);
  has_verified_commit_provenance boolean;
  has_drift_reapplication boolean;
BEGIN
  IF NEW."status" <> 'succeeded' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO report_row
  FROM "reports"
  WHERE "id" = NEW."reportId" AND "projectId" = NEW."projectId" AND "runId" = NEW."runId";

  SELECT * INTO run_row
  FROM "verification_runs"
  WHERE "id" = NEW."runId" AND "projectId" = NEW."projectId";

  IF report_row."kind" IS DISTINCT FROM 'verified'
    OR report_row."coverageNumerator" <> report_row."coverageDenominator"
    OR report_row."coverageDenominator" <= 0
    OR report_row."regressionChecksPassed" IS DISTINCT FROM true
    OR run_row."status" IS DISTINCT FROM 'succeeded'
    OR run_row."coverageNumerator" IS DISTINCT FROM run_row."coverageDenominator"
    OR run_row."regressionChecksPassed" IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'successful verified publication requires a coherent verified report and run'
      USING ERRCODE = '23514';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM "provenance_records"
    WHERE "reportId" = NEW."reportId"
      AND "projectId" = NEW."projectId"
      AND "afterCommitSha" = NEW."verifiedCommitSha"
  ) INTO has_verified_commit_provenance;

  IF NOT has_verified_commit_provenance THEN
    RAISE EXCEPTION 'verified publication commit must be present in report provenance'
      USING ERRCODE = '23514';
  END IF;

  IF NEW."checkedBaseSha" <> NEW."expectedBaseSha" THEN
    IF NEW."driftDetectedAt" IS NULL
      OR NEW."driftReverifiedRunId" IS DISTINCT FROM NEW."runId"
      OR run_row."completedAt" IS NULL
      OR run_row."completedAt" < NEW."driftDetectedAt" THEN
      RAISE EXCEPTION 'branch drift requires a newer directly associated full reverification run'
        USING ERRCODE = '23514';
    END IF;

    SELECT "commitSha" INTO snapshot_commit
    FROM "source_snapshots"
    WHERE "id" = run_row."sourceSnapshotId" AND "projectId" = NEW."projectId";

    IF snapshot_commit IS DISTINCT FROM NEW."checkedBaseSha" THEN
      RAISE EXCEPTION 'drift reverification must be pinned to the checked base SHA'
        USING ERRCODE = '23514';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM "provenance_records"
      WHERE "runId" = NEW."runId"
        AND "projectId" = NEW."projectId"
        AND "kind" = 'patch_application'
        AND "afterCommitSha" = NEW."verifiedCommitSha"
        AND "occurredAt" >= NEW."driftDetectedAt"
    ) INTO has_drift_reapplication;

    IF NOT has_drift_reapplication THEN
      RAISE EXCEPTION 'branch drift requires recorded patch reapplication before reverification'
        USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."driftReverifiedRunId" IS NOT NULL THEN
    RAISE EXCEPTION 'drift reverification may only be attached after detected base-branch drift'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "publications_verified_guard"
  BEFORE INSERT OR UPDATE ON "publications"
  FOR EACH ROW EXECUTE FUNCTION "enforce_verified_publication"();

CREATE OR REPLACE FUNCTION "reject_immutable_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'append-only/immutable table %.% cannot be updated or deleted', TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "source_snapshots_immutable" BEFORE UPDATE OR DELETE ON "source_snapshots" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "intent_contracts_immutable" BEFORE UPDATE OR DELETE ON "intent_contracts" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "requirements_immutable" BEFORE UPDATE OR DELETE ON "requirements" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "verification_plans_immutable" BEFORE UPDATE OR DELETE ON "verification_plans" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "plan_requirements_immutable" BEFORE UPDATE OR DELETE ON "plan_requirements" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "plan_issues_immutable" BEFORE UPDATE OR DELETE ON "plan_issues" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "generated_test_sets_immutable" BEFORE UPDATE OR DELETE ON "generated_test_sets" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "generated_tests_immutable" BEFORE UPDATE OR DELETE ON "generated_tests" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "generated_test_requirements_immutable" BEFORE UPDATE OR DELETE ON "generated_test_requirements" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "run_events_immutable" BEFORE UPDATE OR DELETE ON "run_events" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "findings_immutable" BEFORE UPDATE OR DELETE ON "findings" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "finding_evidence_immutable" BEFORE UPDATE OR DELETE ON "finding_evidence" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "fix_attempt_requirements_immutable" BEFORE UPDATE OR DELETE ON "fix_attempt_requirements" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "reports_immutable" BEFORE UPDATE OR DELETE ON "reports" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "report_decisions_immutable" BEFORE UPDATE OR DELETE ON "report_decisions" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "artifact_links_immutable" BEFORE UPDATE OR DELETE ON "artifact_links" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "provenance_records_immutable" BEFORE UPDATE OR DELETE ON "provenance_records" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
CREATE TRIGGER "audit_events_immutable" BEFORE UPDATE OR DELETE ON "audit_events" FOR EACH ROW EXECUTE FUNCTION "reject_immutable_mutation"();
