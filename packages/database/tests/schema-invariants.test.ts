import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const schema = readFileSync(resolve(packageRoot, 'prisma/schema.prisma'), 'utf8');
const migration = readFileSync(
  resolve(
    packageRoot,
    'prisma/migrations/20260717000100_initial_production_invariants/migration.sql',
  ),
  'utf8',
);
const migrationsRoot = resolve(packageRoot, 'prisma/migrations');
const forwardMigrations = readdirSync(migrationsRoot)
  .filter(
    (entry) =>
      /^\d/.test(entry) && entry > '20260717000100_initial_production_invariants',
  )
  .map((entry) => readFileSync(resolve(migrationsRoot, entry, 'migration.sql'), 'utf8'))
  .join('\n');

function model(name: string): string {
  const match = schema.match(new RegExp(`model ${name} \\{([\\s\\S]*?)\\n\\}`));
  expect(match, `missing Prisma model ${name}`).not.toBeNull();
  return match?.[1] ?? '';
}

describe('guided journey durability', () => {
  it('persists the actionable stage, autosave revision, workflow version and Resolve state', () => {
    const draft = model('VerificationDraft');

    expect(draft).toContain('currentStage');
    expect(draft).toContain('actionableStage');
    expect(draft).toContain('autosaveRevision');
    expect(draft).toContain('version');
    expect(draft).toContain('status');
    expect(draft).toContain('resolveState');
    expect(schema).toMatch(/enum ResolveState[\s\S]*skipped[\s\S]*needs_attention/);
  });

  it.each([
    'User',
    'Account',
    'Session',
    'Project',
    'SourceConnection',
    'VerificationDraft',
    'VerificationRun',
    'FixAttempt',
    'Publication',
    'Artifact',
    'IdempotencyRecord',
  ])('%s has revision and updatedAt for optimistic writes', (name) => {
    expect(model(name)).toMatch(/revision\s+Int/);
    expect(model(name)).toMatch(/updatedAt\s+DateTime/);
  });
});

describe('tenant and immutable-input coherence', () => {
  it('binds each run to project-scoped snapshot, contract, plan and test-set keys', () => {
    const run = model('VerificationRun');

    expect(run).toContain(
      '@relation(fields: [sourceSnapshotId, projectId], references: [id, projectId]',
    );
    expect(run).toContain(
      '@relation(fields: [contractId, projectId, sourceSnapshotId], references: [id, projectId, sourceSnapshotId]',
    );
    expect(run).toContain(
      '@relation(fields: [planId, projectId, sourceSnapshotId, contractId], references: [id, projectId, sourceSnapshotId, contractId]',
    );
    expect(run).toContain(
      '@relation(fields: [generatedTestSetId, projectId, sourceSnapshotId, contractId, planId]',
    );
  });

  it('scopes source ownership and artifact foreign keys to the same project', () => {
    expect(model('SourceConnection')).toContain(
      '@relation(fields: [projectId, ownerId], references: [id, ownerId]',
    );
    expect(model('RunEvent')).toContain(
      '@relation(fields: [artifactId, projectId], references: [id, projectId]',
    );
    expect(model('ArtifactLink')).toContain(
      '@relation(fields: [artifactId, projectId], references: [id, projectId]',
    );
  });

  it('supports multiple directly-associated reverification attempts per fix', () => {
    const run = model('VerificationRun');
    const fix = model('FixAttempt');

    expect(run).toContain('reverificationAttempt');
    expect(run).not.toMatch(/originFixAttemptId\s+String\?\s+@unique/);
    expect(run).toContain('@@unique([originFixAttemptId, reverificationAttempt])');
    expect(fix).toContain('reverificationRuns');
    expect(migration).toContain('enforce_fix_reverification');
  });

  it('binds findings to the exact run contract and prevents denominator substitution', () => {
    const finding = model('Finding');

    expect(finding).toContain('contractId');
    expect(finding).toContain(
      '@relation(fields: [runId, projectId, contractId], references: [id, projectId, contractId]',
    );
    expect(finding).toContain(
      '@relation(fields: [requirementId, projectId, contractId], references: [id, projectId, contractId]',
    );
    expect(migration).toContain('enforce_finding_contract_coverage');
    expect(migration).toContain('confirmed_in_scope_count');
    expect(migration).toContain('in_scope_result_count');
  });

  it('enforces owner-only human decisions and project-scoped idempotency actors', () => {
    for (const name of [
      'Requirement',
      'VerificationPlan',
      'VerificationRun',
      'FixAttempt',
      'ReportDecision',
      'Publication',
      'IdempotencyRecord',
    ]) {
      expect(model(name)).toContain('references: [id, ownerId]');
    }
  });
});

describe('database-enforced evidence invariants', () => {
  it('protects append-only and immutable evidence tables', () => {
    for (const table of [
      'run_events',
      'findings',
      'finding_evidence',
      'reports',
      'provenance_records',
      'audit_events',
    ]) {
      expect(migration).toContain(`CREATE TRIGGER "${table}_immutable"`);
    }

    expect(migration).toContain('protect_run_basis');
    expect(migration).toContain('protect_artifact_content');
  });

  it('requires complete signed artifacts for verified reports', () => {
    expect(migration).toContain('reports_verified_evidence_check');
    expect(migration).toContain('"coverageNumerator" = "coverageDenominator"');
    expect(migration).toContain('"regressionChecksPassed" = true');
    expect(migration).toContain('"pdfArtifactId" IS NOT NULL');
    expect(migration).toContain('"signature" IS NOT NULL');
  });

  it('checks publication verification/drift and source/retention policies', () => {
    expect(migration).toContain('enforce_verified_publication');
    expect(migration).toContain('"driftReverifiedRunId"');
    expect(migration).toContain('source_connections_kind_check');
    expect(migration).toContain('source_snapshots_kind_check');
    expect(migration).toContain('artifacts_retention_check');
    expect(migration).toContain('enforce_publication_source_basis');
    expect(migration).toContain("source_kind IS DISTINCT FROM 'github'");
    expect(migration).toContain('original_snapshot_commit');
    expect(migration).toContain('freeze_terminal_run_evidence');
    expect(migration).toContain('freeze_successful_publication');
    expect(migration).toContain('"retentionUntil" = "createdAt" + INTERVAL \'7 days\'');
    expect(migration).toContain('"retentionUntil" = "createdAt" + INTERVAL \'90 days\'');
    expect(migration).toContain('"expiresAt" >= "retentionUntil"');
    expect(migration).toContain('"deletedAt" >= "retentionUntil"');
  });

  it('constrains predecessor chains and a single current journey', () => {
    expect(migration).toContain('verification_drafts_one_current');
    expect(migration).toContain('version_predecessor_not_self');
    expect(migration).toContain('previousSnapshotId');
    expect(migration).toContain('previousContractId');
    expect(migration).toContain('previousPlanId');
    expect(migration).toContain('previousReportId');
  });
});

describe('live runtime durable state', () => {
  it('models GitHub installations and relates source connections without removing the raw ID', () => {
    const installation = model('GitHubInstallation');
    const source = model('SourceConnection');

    expect(installation).toMatch(/externalInstallationId\s+String\s+@unique\b/);
    expect(installation).toContain('repositorySelection');
    expect(installation).toContain('permissions');
    expect(installation).toContain('revision');
    expect(installation).toContain('sourceConnections');
    expect(source).toMatch(/githubInstallationId\s+String\?/);
    expect(source).toContain('githubInstallationRecordId');
    expect(source).toContain(
      '@relation(fields: [githubInstallationRecordId, ownerId], references: [id, ownerId]',
    );
  });

  it('models tenant-coherent multipart upload sessions with unique object coordinates', () => {
    const upload = model('UploadSession');

    expect(upload).toContain(
      '@relation(fields: [projectId, ownerId], references: [id, ownerId]',
    );
    expect(upload).toMatch(/storageKey\s+String\s+@unique/);
    expect(upload).toMatch(/uploadId\s+String\s+@unique/);
    expect(upload).toContain('expectedSizeBytes');
    expect(upload).toContain('completedDigest');
    expect(upload).toContain('completedSizeBytes');
    expect(upload).toContain('expiresAt');
  });

  it('models replay-safe webhook deliveries without raw payloads or signatures', () => {
    const delivery = model('WebhookDelivery');

    expect(delivery).toMatch(/githubDeliveryId\s+String\s+@unique/);
    expect(delivery).toContain('payloadHash');
    expect(delivery).toContain('installationId');
    expect(delivery).toContain('safeFailureCode');
    expect(delivery).toContain('safeFailureMessage');
    expect(delivery).not.toMatch(/rawPayload|payload\s+Json|signature/);
  });

  it('models project/run-coherent phase attempts and unique attempt numbers', () => {
    const attempt = model('WorkflowPhaseAttempt');

    expect(attempt).toContain(
      '@relation(fields: [runId, projectId], references: [id, projectId]',
    );
    expect(attempt).toContain('@@unique([runId, phase, attempt])');
    expect(attempt).toContain('inputArtifacts');
    expect(attempt).toContain('outputArtifacts');
    expect(attempt).toContain('inputDigest');
    expect(attempt).toContain('outputDigest');
    expect(attempt).toContain('runnerImageDigest');
  });

  it('adds database checks for tenant coherence, completion coherence, and nonnegative values', () => {
    expect(forwardMigrations).toMatch(
      /CONSTRAINT "github_installations_revision_nonnegative" CHECK \("revision" >= 0\)/,
    );
    expect(forwardMigrations).toMatch(
      /CONSTRAINT "upload_sessions_revision_nonnegative" CHECK \("revision" >= 0\)/,
    );
    expect(forwardMigrations).toContain('upload_sessions_expected_size_nonnegative');
    expect(forwardMigrations).toContain('upload_sessions_completed_size_nonnegative');
    expect(forwardMigrations).toContain('upload_sessions_completion_coherence');
    expect(forwardMigrations).toContain('workflow_phase_attempts_attempt_nonnegative');
    expect(forwardMigrations).toContain('source_connections_github_installation_owner_fkey');
    expect(forwardMigrations).toContain('upload_sessions_project_owner_fkey');
    expect(forwardMigrations).toContain('workflow_phase_attempts_run_project_fkey');
  });

  it('requires exactly one revision increment for mutable live records', () => {
    expect(forwardMigrations).toMatch(
      /CREATE TRIGGER "github_installations_revision_guard"[\s\S]*?BEFORE UPDATE ON "github_installations"[\s\S]*?EXECUTE FUNCTION "enforce_revision_increment"\(\)/,
    );
    expect(forwardMigrations).toMatch(
      /CREATE TRIGGER "upload_sessions_revision_guard"[\s\S]*?BEFORE UPDATE ON "upload_sessions"[\s\S]*?EXECUTE FUNCTION "enforce_revision_increment"\(\)/,
    );
  });

  it('guards webhook and phase terminal states and upload state transitions', () => {
    expect(forwardMigrations).toContain('webhook_deliveries_terminal_state_check');
    expect(forwardMigrations).toContain('workflow_phase_attempts_terminal_state_check');
    expect(forwardMigrations).toContain('protect_webhook_delivery');
    expect(forwardMigrations).toContain('protect_terminal_phase_attempt');
    expect(forwardMigrations).toContain('enforce_upload_session_transition');
    expect(forwardMigrations).toContain('protect_completed_upload_content');
    expect(forwardMigrations).toContain('CREATE TRIGGER "webhook_deliveries_protected"');
    expect(forwardMigrations).toContain('CREATE TRIGGER "workflow_phase_attempts_protected"');
    expect(forwardMigrations).toContain('CREATE TRIGGER "upload_sessions_transition_guard"');
  });
});
