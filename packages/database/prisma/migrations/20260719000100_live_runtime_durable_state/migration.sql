-- Runtime integrations and worker execution state are intentionally added in a
-- forward-only migration so the initial production baseline remains immutable.

CREATE TYPE "GitHubAccountType" AS ENUM ('user', 'organization');
CREATE TYPE "GitHubRepositorySelection" AS ENUM ('all', 'selected');
CREATE TYPE "GitHubInstallationStatus" AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE "UploadSessionStatus" AS ENUM ('initiated', 'uploading', 'completed', 'expired', 'aborted');
CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('received', 'processing', 'succeeded', 'failed', 'ignored');
CREATE TYPE "WorkflowPhaseAttemptStatus" AS ENUM ('queued', 'running', 'succeeded', 'failed', 'cancelled');

CREATE TABLE "github_installations" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "externalInstallationId" VARCHAR(64) NOT NULL,
    "accountLogin" VARCHAR(255) NOT NULL,
    "accountType" "GitHubAccountType" NOT NULL,
    "repositorySelection" "GitHubRepositorySelection" NOT NULL,
    "permissions" JSONB NOT NULL,
    "status" "GitHubInstallationStatus" NOT NULL DEFAULT 'active',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "suspendedAt" TIMESTAMPTZ(6),
    "deletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "github_installations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "github_installations_revision_nonnegative" CHECK ("revision" >= 0),
    CONSTRAINT "github_installations_status_timestamps_check" CHECK (
      ("status" = 'active' AND "suspendedAt" IS NULL AND "deletedAt" IS NULL)
      OR ("status" = 'suspended' AND "suspendedAt" IS NOT NULL AND "deletedAt" IS NULL)
      OR ("status" = 'deleted' AND "deletedAt" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "github_installations_externalInstallationId_key"
  ON "github_installations"("externalInstallationId");
CREATE UNIQUE INDEX "github_installations_id_ownerId_key"
  ON "github_installations"("id", "ownerId");
CREATE INDEX "github_installations_ownerId_status_idx"
  ON "github_installations"("ownerId", "status");
CREATE INDEX "github_installations_accountLogin_status_idx"
  ON "github_installations"("accountLogin", "status");

ALTER TABLE "github_installations"
  ADD CONSTRAINT "github_installations_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "source_connections" ADD COLUMN "githubInstallationRecordId" TEXT;
CREATE INDEX "source_connections_githubInstallationRecordId_idx"
  ON "source_connections"("githubInstallationRecordId");
ALTER TABLE "source_connections"
  ADD CONSTRAINT "source_connections_github_installation_owner_fkey"
  FOREIGN KEY ("githubInstallationRecordId", "ownerId")
  REFERENCES "github_installations"("id", "ownerId") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "upload_sessions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "contentType" VARCHAR(255) NOT NULL,
    "storageBucket" VARCHAR(255) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "expectedSizeBytes" BIGINT NOT NULL,
    "completedDigest" VARCHAR(128),
    "completedSizeBytes" BIGINT,
    "status" "UploadSessionStatus" NOT NULL DEFAULT 'initiated',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "upload_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "upload_sessions_revision_nonnegative" CHECK ("revision" >= 0),
    CONSTRAINT "upload_sessions_zip_content_type_check" CHECK ("contentType" = 'application/zip'),
    CONSTRAINT "upload_sessions_expected_size_nonnegative" CHECK ("expectedSizeBytes" >= 0),
    CONSTRAINT "upload_sessions_completed_size_nonnegative" CHECK (
      "completedSizeBytes" IS NULL OR "completedSizeBytes" >= 0
    ),
    CONSTRAINT "upload_sessions_expiry_check" CHECK ("expiresAt" > "createdAt"),
    CONSTRAINT "upload_sessions_completion_coherence" CHECK (
      (
        "status" = 'completed'
        AND "completedDigest" IS NOT NULL
        AND "completedSizeBytes" IS NOT NULL
        AND "completedAt" IS NOT NULL
        AND "completedAt" <= "updatedAt"
      )
      OR (
        "status" <> 'completed'
        AND "completedDigest" IS NULL
        AND "completedSizeBytes" IS NULL
        AND "completedAt" IS NULL
      )
    )
);

CREATE UNIQUE INDEX "upload_sessions_storageKey_key" ON "upload_sessions"("storageKey");
CREATE UNIQUE INDEX "upload_sessions_uploadId_key" ON "upload_sessions"("uploadId");
CREATE INDEX "upload_sessions_projectId_status_createdAt_idx"
  ON "upload_sessions"("projectId", "status", "createdAt");
CREATE INDEX "upload_sessions_ownerId_status_idx" ON "upload_sessions"("ownerId", "status");
CREATE INDEX "upload_sessions_expiresAt_status_idx" ON "upload_sessions"("expiresAt", "status");

ALTER TABLE "upload_sessions"
  ADD CONSTRAINT "upload_sessions_project_owner_fkey"
  FOREIGN KEY ("projectId", "ownerId") REFERENCES "projects"("id", "ownerId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "upload_sessions"
  ADD CONSTRAINT "upload_sessions_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "webhook_deliveries" (
    "id" TEXT NOT NULL,
    "githubDeliveryId" VARCHAR(128) NOT NULL,
    "eventName" VARCHAR(128) NOT NULL,
    "payloadHash" VARCHAR(128) NOT NULL,
    "installationId" TEXT,
    "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'received',
    "safeFailureCode" VARCHAR(128),
    "safeFailureMessage" TEXT,
    "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(6),
    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "webhook_deliveries_terminal_state_check" CHECK (
      (
        "status" IN ('received', 'processing')
        AND "processedAt" IS NULL
        AND "safeFailureCode" IS NULL
        AND "safeFailureMessage" IS NULL
      )
      OR (
        "status" IN ('succeeded', 'ignored')
        AND "processedAt" IS NOT NULL
        AND "safeFailureCode" IS NULL
        AND "safeFailureMessage" IS NULL
      )
      OR (
        "status" = 'failed'
        AND "processedAt" IS NOT NULL
        AND "safeFailureCode" IS NOT NULL
        AND "safeFailureMessage" IS NOT NULL
      )
    )
);

CREATE UNIQUE INDEX "webhook_deliveries_githubDeliveryId_key"
  ON "webhook_deliveries"("githubDeliveryId");
CREATE INDEX "webhook_deliveries_installationId_receivedAt_idx"
  ON "webhook_deliveries"("installationId", "receivedAt");
CREATE INDEX "webhook_deliveries_status_receivedAt_idx"
  ON "webhook_deliveries"("status", "receivedAt");
ALTER TABLE "webhook_deliveries"
  ADD CONSTRAINT "webhook_deliveries_installationId_fkey"
  FOREIGN KEY ("installationId") REFERENCES "github_installations"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "workflow_phase_attempts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "phase" VARCHAR(128) NOT NULL,
    "attempt" INTEGER NOT NULL,
    "status" "WorkflowPhaseAttemptStatus" NOT NULL DEFAULT 'queued',
    "inputArtifacts" JSONB,
    "outputArtifacts" JSONB,
    "inputDigest" VARCHAR(128),
    "outputDigest" VARCHAR(128),
    "safeFailureCode" VARCHAR(128),
    "safeFailureMessage" TEXT,
    "runnerImageDigest" VARCHAR(255),
    "queuedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "workflow_phase_attempts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_phase_attempts_attempt_nonnegative" CHECK ("attempt" >= 0),
    CONSTRAINT "workflow_phase_attempts_input_reference_check" CHECK (
      "inputArtifacts" IS NOT NULL OR "inputDigest" IS NOT NULL
    ),
    CONSTRAINT "workflow_phase_attempts_timestamp_order_check" CHECK (
      "startedAt" IS NULL OR "startedAt" >= "queuedAt"
    ),
    CONSTRAINT "workflow_phase_attempts_completion_order_check" CHECK (
      "completedAt" IS NULL OR "startedAt" IS NULL OR "completedAt" >= "startedAt"
    ),
    CONSTRAINT "workflow_phase_attempts_terminal_state_check" CHECK (
      (
        "status" = 'queued'
        AND "startedAt" IS NULL AND "completedAt" IS NULL
        AND "outputArtifacts" IS NULL AND "outputDigest" IS NULL
        AND "safeFailureCode" IS NULL AND "safeFailureMessage" IS NULL
      )
      OR (
        "status" = 'running'
        AND "startedAt" IS NOT NULL AND "completedAt" IS NULL
        AND "outputArtifacts" IS NULL AND "outputDigest" IS NULL
        AND "safeFailureCode" IS NULL AND "safeFailureMessage" IS NULL
      )
      OR (
        "status" = 'succeeded'
        AND "startedAt" IS NOT NULL AND "completedAt" IS NOT NULL
        AND ("outputArtifacts" IS NOT NULL OR "outputDigest" IS NOT NULL)
        AND "safeFailureCode" IS NULL AND "safeFailureMessage" IS NULL
      )
      OR (
        "status" = 'failed'
        AND "startedAt" IS NOT NULL AND "completedAt" IS NOT NULL
        AND "safeFailureCode" IS NOT NULL AND "safeFailureMessage" IS NOT NULL
      )
      OR (
        "status" = 'cancelled'
        AND "completedAt" IS NOT NULL
        AND "outputArtifacts" IS NULL AND "outputDigest" IS NULL
        AND "safeFailureCode" IS NULL AND "safeFailureMessage" IS NULL
      )
    )
);

CREATE UNIQUE INDEX "workflow_phase_attempts_runId_phase_attempt_key"
  ON "workflow_phase_attempts"("runId", "phase", "attempt");
CREATE INDEX "workflow_phase_attempts_projectId_status_createdAt_idx"
  ON "workflow_phase_attempts"("projectId", "status", "createdAt");
CREATE INDEX "workflow_phase_attempts_runId_phase_status_idx"
  ON "workflow_phase_attempts"("runId", "phase", "status");
ALTER TABLE "workflow_phase_attempts"
  ADD CONSTRAINT "workflow_phase_attempts_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "workflow_phase_attempts"
  ADD CONSTRAINT "workflow_phase_attempts_run_project_fkey"
  FOREIGN KEY ("runId", "projectId") REFERENCES "verification_runs"("id", "projectId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TRIGGER "github_installations_revision_guard"
BEFORE UPDATE ON "github_installations"
FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();

CREATE TRIGGER "upload_sessions_revision_guard"
BEFORE UPDATE ON "upload_sessions"
FOR EACH ROW EXECUTE FUNCTION "enforce_revision_increment"();

CREATE OR REPLACE FUNCTION enforce_upload_session_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."projectId" IS DISTINCT FROM OLD."projectId"
     OR NEW."ownerId" IS DISTINCT FROM OLD."ownerId"
     OR NEW."fileName" IS DISTINCT FROM OLD."fileName"
     OR NEW."contentType" IS DISTINCT FROM OLD."contentType"
     OR NEW."storageBucket" IS DISTINCT FROM OLD."storageBucket"
     OR NEW."storageKey" IS DISTINCT FROM OLD."storageKey"
     OR NEW."uploadId" IS DISTINCT FROM OLD."uploadId"
     OR NEW."expectedSizeBytes" IS DISTINCT FROM OLD."expectedSizeBytes"
     OR NEW."expiresAt" IS DISTINCT FROM OLD."expiresAt"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'upload session identity and upload coordinates are immutable'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT (
    NEW."status" = OLD."status"
    OR (OLD."status" = 'initiated' AND NEW."status" IN ('uploading', 'expired', 'aborted'))
    OR (OLD."status" = 'uploading' AND NEW."status" IN ('completed', 'expired', 'aborted'))
  ) THEN
    RAISE EXCEPTION 'invalid upload session status transition'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD."status" = 'completed' AND (
    NEW."completedDigest" IS DISTINCT FROM OLD."completedDigest"
    OR NEW."completedSizeBytes" IS DISTINCT FROM OLD."completedSizeBytes"
    OR NEW."completedAt" IS DISTINCT FROM OLD."completedAt"
  ) THEN
    RAISE EXCEPTION 'completed upload content metadata is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION protect_completed_upload_content()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."completedDigest" IS NOT NULL AND (
    NEW."completedDigest" IS DISTINCT FROM OLD."completedDigest"
    OR NEW."completedSizeBytes" IS DISTINCT FROM OLD."completedSizeBytes"
    OR NEW."completedAt" IS DISTINCT FROM OLD."completedAt"
  ) THEN
    RAISE EXCEPTION 'completed upload content metadata is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "upload_sessions_transition_guard"
BEFORE UPDATE ON "upload_sessions"
FOR EACH ROW EXECUTE FUNCTION enforce_upload_session_transition();

CREATE TRIGGER "upload_sessions_completed_content_guard"
BEFORE UPDATE ON "upload_sessions"
FOR EACH ROW EXECUTE FUNCTION protect_completed_upload_content();

CREATE OR REPLACE FUNCTION protect_webhook_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."githubDeliveryId" IS DISTINCT FROM OLD."githubDeliveryId"
     OR NEW."eventName" IS DISTINCT FROM OLD."eventName"
     OR NEW."payloadHash" IS DISTINCT FROM OLD."payloadHash"
     OR NEW."installationId" IS DISTINCT FROM OLD."installationId"
     OR NEW."receivedAt" IS DISTINCT FROM OLD."receivedAt" THEN
    RAISE EXCEPTION 'webhook delivery identity and evidence are immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."status" IN ('succeeded', 'failed', 'ignored') THEN
    RAISE EXCEPTION 'terminal webhook deliveries are immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NOT (
    NEW."status" = OLD."status"
    OR (OLD."status" = 'received' AND NEW."status" IN ('processing', 'succeeded', 'failed', 'ignored'))
    OR (OLD."status" = 'processing' AND NEW."status" IN ('succeeded', 'failed', 'ignored'))
  ) THEN
    RAISE EXCEPTION 'invalid webhook delivery status transition'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "webhook_deliveries_protected"
BEFORE UPDATE OR DELETE ON "webhook_deliveries"
FOR EACH ROW EXECUTE FUNCTION protect_webhook_delivery();

CREATE OR REPLACE FUNCTION protect_terminal_phase_attempt()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."projectId" IS DISTINCT FROM OLD."projectId"
     OR NEW."runId" IS DISTINCT FROM OLD."runId"
     OR NEW."phase" IS DISTINCT FROM OLD."phase"
     OR NEW."attempt" IS DISTINCT FROM OLD."attempt"
     OR NEW."inputArtifacts" IS DISTINCT FROM OLD."inputArtifacts"
     OR NEW."inputDigest" IS DISTINCT FROM OLD."inputDigest"
     OR NEW."queuedAt" IS DISTINCT FROM OLD."queuedAt"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'workflow phase attempt identity and input evidence are immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."status" IN ('succeeded', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'terminal workflow phase attempts are immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NOT (
    NEW."status" = OLD."status"
    OR (OLD."status" = 'queued' AND NEW."status" IN ('running', 'cancelled'))
    OR (OLD."status" = 'running' AND NEW."status" IN ('succeeded', 'failed', 'cancelled'))
  ) THEN
    RAISE EXCEPTION 'invalid workflow phase attempt status transition'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "workflow_phase_attempts_protected"
BEFORE UPDATE OR DELETE ON "workflow_phase_attempts"
FOR EACH ROW EXECUTE FUNCTION protect_terminal_phase_attempt();
