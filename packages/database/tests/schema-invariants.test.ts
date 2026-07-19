import { readFileSync } from 'node:fs';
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
