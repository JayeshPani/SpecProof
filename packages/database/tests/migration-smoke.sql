\set ON_ERROR_STOP on

BEGIN;

-- Individual-account ownership basis -------------------------------------------------

INSERT INTO "users" (
  "id", "email", "status", "revision", "createdAt", "updatedAt"
) VALUES
  ('smoke-owner', 'owner@example.test', 'active', 0, now(), now()),
  ('smoke-outsider', 'outsider@example.test', 'active', 0, now(), now());

INSERT INTO "projects" (
  "id", "ownerId", "slug", "name", "revision", "createdAt", "updatedAt"
) VALUES (
  'smoke-project', 'smoke-owner', 'smoke-project', 'Migration smoke', 0, now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "source_connections" (
      "id", "projectId", "ownerId", "kind", "status", "displayName",
      "externalLocator", "revision", "createdAt", "updatedAt"
    ) VALUES (
      'invalid-github-source', 'smoke-project', 'smoke-owner',
      'github', 'active', 'Invalid GitHub source', 'github:invalid', 0, now(), now()
    );
    RAISE EXCEPTION 'source kind check did not reject missing GitHub metadata';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "source_connections" (
  "id", "projectId", "ownerId", "kind", "status", "displayName",
  "externalLocator", "githubInstallationId", "githubOwner", "githubRepository",
  "defaultBranch", "revision", "createdAt", "updatedAt"
) VALUES
  (
    'source-main', 'smoke-project', 'smoke-owner', 'github', 'active', 'Main repository',
    'github:specproof/main', '1001', 'specproof', 'main', 'main', 0, now(), now()
  ),
  (
    'source-other', 'smoke-project', 'smoke-owner', 'github', 'active', 'Other repository',
    'github:specproof/other', '1002', 'specproof', 'other', 'main', 0, now(), now()
  );

INSERT INTO "source_connections" (
  "id", "projectId", "ownerId", "kind", "status", "displayName",
  "externalLocator", "revision", "createdAt", "updatedAt"
) VALUES (
  'source-zip', 'smoke-project', 'smoke-owner', 'zip', 'active', 'ZIP upload',
  'zip:smoke', 0, now(), now()
);

-- Locked retention: exact 7/90-day windows and no early expiry/deletion ------------

DO $test$
BEGIN
  BEGIN
    INSERT INTO "artifacts" (
      "id", "projectId", "kind", "storageProvider", "storageBucket",
      "storageRegion", "storageKey", "contentType", "contentHash", "byteSize",
      "revision", "retentionUntil", "createdAt", "updatedAt"
    ) VALUES (
      'raw-six-days', 'smoke-project', 'raw_log', 's3', 'smoke', 'us-east-1',
      'smoke/raw-six.log', 'text/plain', 'hash:raw-six', 1, 0,
      now() + interval '6 days', now(), now()
    );
    RAISE EXCEPTION 'retention check accepted a non-default six-day raw log';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "artifacts" (
      "id", "projectId", "kind", "storageProvider", "storageBucket",
      "storageRegion", "storageKey", "contentType", "contentHash", "byteSize",
      "revision", "retentionUntil", "createdAt", "updatedAt"
    ) VALUES (
      'raw-eight-days', 'smoke-project', 'raw_log', 's3', 'smoke', 'us-east-1',
      'smoke/raw-eight.log', 'text/plain', 'hash:raw-eight', 1, 0,
      now() + interval '8 days', now(), now()
    );
    RAISE EXCEPTION 'retention check accepted an eight-day raw log';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "artifacts" (
      "id", "projectId", "kind", "storageProvider", "storageBucket",
      "storageRegion", "storageKey", "contentType", "contentHash", "byteSize",
      "revision", "retentionUntil", "expiresAt", "createdAt", "updatedAt"
    ) VALUES (
      'raw-early-expiry', 'smoke-project', 'raw_log', 's3', 'smoke', 'us-east-1',
      'smoke/raw-early-expiry.log', 'text/plain', 'hash:raw-expiry', 1, 0,
      now() + interval '7 days', now() + interval '6 days', now(), now()
    );
    RAISE EXCEPTION 'retention check accepted expiry before retentionUntil';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "artifacts" (
      "id", "projectId", "kind", "storageProvider", "storageBucket",
      "storageRegion", "storageKey", "contentType", "contentHash", "byteSize",
      "revision", "retentionUntil", "createdAt", "updatedAt", "deletedAt"
    ) VALUES (
      'raw-early-deletion', 'smoke-project', 'raw_log', 's3', 'smoke', 'us-east-1',
      'smoke/raw-early-deletion.log', 'text/plain', 'hash:raw-deletion', 1, 0,
      now() + interval '7 days', now(), now(), now() + interval '6 days'
    );
    RAISE EXCEPTION 'retention check accepted deletion before retentionUntil';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "artifacts" (
  "id", "projectId", "kind", "storageProvider", "storageBucket",
  "storageRegion", "storageKey", "contentType", "contentHash", "byteSize",
  "revision", "retentionUntil", "createdAt", "updatedAt"
) VALUES
  (
    'raw-exact-seven', 'smoke-project', 'raw_log', 's3', 'smoke', 'us-east-1',
    'smoke/raw-exact-seven.log', 'text/plain', 'hash:raw-seven', 1, 0,
    now() + interval '7 days', now(), now()
  ),
  (
    'source-bundle-1', 'smoke-project', 'source_bundle', 's3', 'smoke', 'us-east-1',
    'smoke/source-1.tgz', 'application/gzip', 'hash:source-1', 1, 0,
    now() + interval '7 days', now(), now()
  ),
  (
    'source-bundle-2', 'smoke-project', 'source_bundle', 's3', 'smoke', 'us-east-1',
    'smoke/source-2.tgz', 'application/gzip', 'hash:source-2', 1, 0,
    now() + interval '7 days', now(), now()
  );

INSERT INTO "artifacts" (
  "id", "projectId", "kind", "storageProvider", "storageBucket",
  "storageRegion", "storageKey", "contentType", "contentHash", "byteSize",
  "revision", "retentionUntil", "expiresAt", "createdAt", "updatedAt", "deletedAt"
) VALUES (
  'raw-retention-elapsed', 'smoke-project', 'raw_log', 's3', 'smoke', 'us-east-1',
  'smoke/raw-retention-elapsed.log', 'text/plain', 'hash:raw-elapsed', 1, 0,
  now() - interval '1 day', now(), now() - interval '8 days', now(), now()
);

-- Source-snapshot defaults and predecessor behavior ---------------------------------

DO $test$
BEGIN
  BEGIN
    INSERT INTO "source_snapshots" (
      "id", "projectId", "sourceConnectionId", "bundleArtifactId", "version",
      "kind", "branch", "commitSha", "contentDigest", "importedAt",
      "retentionUntil", "createdAt"
    ) VALUES (
      'snapshot-six-days', 'smoke-project', 'source-main', 'source-bundle-1', 1,
      'github', 'main', repeat('a', 40), 'digest:snapshot-six', now(),
      now() + interval '6 days', now()
    );
    RAISE EXCEPTION 'snapshot check accepted a non-default six-day retention';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "source_snapshots" (
      "id", "projectId", "sourceConnectionId", "bundleArtifactId", "version",
      "kind", "branch", "commitSha", "contentDigest", "importedAt",
      "retentionUntil", "createdAt"
    ) VALUES (
      'snapshot-eight-days', 'smoke-project', 'source-main', 'source-bundle-1', 1,
      'github', 'main', repeat('a', 40), 'digest:snapshot-eight', now(),
      now() + interval '8 days', now()
    );
    RAISE EXCEPTION 'snapshot check accepted an eight-day retention';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "source_snapshots" (
  "id", "projectId", "sourceConnectionId", "bundleArtifactId", "version",
  "kind", "branch", "commitSha", "contentDigest", "importedAt",
  "retentionUntil", "createdAt"
) VALUES (
  'snapshot-1', 'smoke-project', 'source-main', 'source-bundle-1', 1,
  'github', 'main', repeat('a', 40), 'digest:snapshot-1', now(),
  now() + interval '7 days', now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "source_snapshots" (
      "id", "projectId", "sourceConnectionId", "previousSnapshotId",
      "bundleArtifactId", "version", "kind", "branch", "commitSha",
      "contentDigest", "importedAt", "retentionUntil", "createdAt"
    ) VALUES (
      'snapshot-gap', 'smoke-project', 'source-main', 'snapshot-1',
      'source-bundle-2', 4, 'github', 'main', repeat('b', 40),
      'digest:snapshot-gap', now(), now() + interval '7 days', now()
    );
    RAISE EXCEPTION 'snapshot predecessor accepted a non-sequential version';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "source_snapshots" (
  "id", "projectId", "sourceConnectionId", "previousSnapshotId",
  "bundleArtifactId", "version", "kind", "branch", "commitSha",
  "contentDigest", "importedAt", "retentionUntil", "createdAt"
) VALUES (
  'snapshot-2', 'smoke-project', 'source-main', 'snapshot-1',
  'source-bundle-2', 2, 'github', 'main', repeat('b', 40),
  'digest:snapshot-2', now(), now() + interval '7 days', now()
);

-- Confirmed contract, requirement, plan, and test-set lineage ------------------------

INSERT INTO "intent_contracts" (
  "id", "projectId", "sourceSnapshotId", "version", "status", "sourceIntent",
  "contentHash", "confirmedAt", "createdAt"
) VALUES (
  'contract-1', 'smoke-project', 'snapshot-1', 1, 'confirmed',
  'Password reset links must be secure.', 'hash:contract-1', now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "requirements" (
      "id", "projectId", "contractId", "reviewedById", "logicalKey", "ordinal",
      "origin", "disposition", "statement", "contentHash", "reviewedAt", "createdAt"
    ) VALUES (
      'requirement-1', 'smoke-project', 'contract-1', 'smoke-outsider',
      'single-use-token', 1, 'explicit', 'in_scope', 'Tokens are single use.',
      'hash:req-1', now(), now()
    );
    RAISE EXCEPTION 'requirement review accepted a non-owner reviewer';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "requirements" (
  "id", "projectId", "contractId", "reviewedById", "logicalKey", "ordinal",
  "origin", "disposition", "statement", "contentHash", "reviewedAt", "createdAt"
) VALUES
  (
    'requirement-1', 'smoke-project', 'contract-1', 'smoke-owner',
    'single-use-token', 1, 'explicit', 'in_scope', 'Tokens are single use.',
    'hash:req-1', now(), now()
  ),
  (
    'requirement-2', 'smoke-project', 'contract-1', 'smoke-owner',
    'invalidate-old-link', 2, 'explicit', 'in_scope', 'New links invalidate old links.',
    'hash:req-2', now(), now()
  );

INSERT INTO "intent_contracts" (
  "id", "projectId", "sourceSnapshotId", "previousContractId", "version", "status",
  "sourceIntent", "contentHash", "confirmedAt", "createdAt"
) VALUES (
  'contract-2', 'smoke-project', 'snapshot-2', 'contract-1', 2, 'confirmed',
  'Password reset links remain secure after branch drift.', 'hash:contract-2', now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "requirements" (
      "id", "projectId", "contractId", "previousRequirementId", "reviewedById",
      "logicalKey", "ordinal", "origin", "disposition", "statement", "contentHash",
      "reviewedAt", "createdAt"
    ) VALUES (
      'requirement-3', 'smoke-project', 'contract-2', 'requirement-1', 'smoke-outsider',
      'single-use-token', 1, 'explicit', 'in_scope', 'Tokens remain single use.',
      'hash:req-3', now(), now()
    );
    RAISE EXCEPTION 'successor requirement accepted a non-owner reviewer';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "requirements" (
  "id", "projectId", "contractId", "previousRequirementId", "reviewedById",
  "logicalKey", "ordinal", "origin", "disposition", "statement", "contentHash",
  "reviewedAt", "createdAt"
) VALUES (
  'requirement-3', 'smoke-project', 'contract-2', 'requirement-1', 'smoke-owner',
  'single-use-token', 1, 'explicit', 'in_scope', 'Tokens remain single use.',
  'hash:req-3', now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "verification_plans" (
      "id", "projectId", "sourceSnapshotId", "contractId", "approvedById", "version",
      "status", "summary", "sandboxPolicy", "commandManifest", "contentHash",
      "approvedAt", "createdAt"
    ) VALUES (
      'plan-1', 'smoke-project', 'snapshot-1', 'contract-1', 'smoke-outsider', 1,
      'approved', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 'hash:plan-1', now(), now()
    );
    RAISE EXCEPTION 'verification plan accepted a non-owner approver';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "verification_plans" (
  "id", "projectId", "sourceSnapshotId", "contractId", "approvedById", "version",
  "status", "summary", "sandboxPolicy", "commandManifest", "contentHash",
  "approvedAt", "createdAt"
) VALUES (
  'plan-1', 'smoke-project', 'snapshot-1', 'contract-1', 'smoke-owner', 1,
  'approved', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 'hash:plan-1', now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "verification_plans" (
      "id", "projectId", "sourceSnapshotId", "contractId", "previousPlanId",
      "approvedById", "version", "status", "summary", "sandboxPolicy",
      "commandManifest", "contentHash", "approvedAt", "createdAt"
    ) VALUES (
      'plan-2', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-1',
      'smoke-outsider', 2, 'approved', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb,
      'hash:plan-2', now(), now()
    );
    RAISE EXCEPTION 'successor plan accepted a non-owner approver';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "verification_plans" (
  "id", "projectId", "sourceSnapshotId", "contractId", "previousPlanId",
  "approvedById", "version", "status", "summary", "sandboxPolicy",
  "commandManifest", "contentHash", "approvedAt", "createdAt"
) VALUES (
  'plan-2', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-1',
  'smoke-owner', 2, 'approved', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb,
  'hash:plan-2', now(), now()
);

INSERT INTO "generated_test_sets" (
  "id", "projectId", "sourceSnapshotId", "contractId", "planId", "version",
  "framework", "status", "contentHash", "createdAt"
) VALUES (
  'test-set-1', 'smoke-project', 'snapshot-1', 'contract-1', 'plan-1', 1,
  'vitest', 'approved', 'hash:test-set-1', now()
);

INSERT INTO "generated_test_sets" (
  "id", "projectId", "sourceSnapshotId", "contractId", "planId",
  "previousTestSetId", "version", "framework", "status", "contentHash", "createdAt"
) VALUES (
  'test-set-2', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-2',
  'test-set-1', 2, 'vitest', 'approved', 'hash:test-set-2', now()
);

-- Original terminal run and exact-contract findings ---------------------------------

INSERT INTO "verification_runs" (
  "id", "projectId", "sourceSnapshotId", "contractId", "planId",
  "generatedTestSetId", "version", "stage", "status", "revision",
  "runnerImageDigest", "coverageNumerator", "coverageDenominator",
  "coverageBasisHash", "existingTestsPassed", "existingTestsTotal",
  "generatedTestsPassed", "generatedTestsTotal", "regressionChecksPassed",
  "startedAt", "completedAt", "createdAt", "updatedAt"
) VALUES (
  'run-1', 'smoke-project', 'snapshot-1', 'contract-1', 'plan-1',
  'test-set-1', 1, 'verify', 'succeeded', 0, 'runner@sha256:one',
  2, 2, 'basis:contract-1', 14, 14, 2, 2, true,
  now() - interval '5 minutes', now() - interval '4 minutes', now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "findings" (
      "id", "projectId", "runId", "contractId", "requirementId", "status",
      "summary", "isCoverageEligible", "evidenceHash", "createdAt"
    ) VALUES (
      'finding-substitution', 'smoke-project', 'run-1', 'contract-2',
      'requirement-3', 'verified', 'Wrong-contract substitute.', true,
      'hash:finding-substitution', now()
    );
    RAISE EXCEPTION 'finding guard accepted a requirement from another contract';
  EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "findings" (
  "id", "projectId", "runId", "contractId", "requirementId", "status",
  "summary", "isCoverageEligible", "evidenceHash", "createdAt"
) VALUES (
  'finding-1', 'smoke-project', 'run-1', 'contract-1', 'requirement-1',
  'verified', 'Single-use behavior verified.', true, 'hash:finding-1', now()
);

INSERT INTO "artifacts" (
  "id", "projectId", "kind", "storageProvider", "storageBucket", "storageRegion",
  "storageKey", "contentType", "contentHash", "byteSize", "revision",
  "retentionUntil", "createdAt", "updatedAt"
) VALUES
  ('report-1-html', 'smoke-project', 'report_html', 's3', 'smoke', 'us-east-1', 'smoke/report-1.html', 'text/html', 'hash:report-1-html', 1, 0, now() + interval '90 days', now(), now()),
  ('report-1-pdf', 'smoke-project', 'report_pdf', 's3', 'smoke', 'us-east-1', 'smoke/report-1.pdf', 'application/pdf', 'hash:report-1-pdf', 1, 0, now() + interval '90 days', now(), now()),
  ('report-1-json', 'smoke-project', 'report_json', 's3', 'smoke', 'us-east-1', 'smoke/report-1.json', 'application/json', 'hash:report-1-json', 1, 0, now() + interval '90 days', now(), now());

DO $test$
BEGIN
  BEGIN
    INSERT INTO "reports" (
      "id", "projectId", "runId", "sourceSnapshotId", "contractId",
      "htmlArtifactId", "pdfArtifactId", "jsonArtifactId", "version", "kind",
      "coverageNumerator", "coverageDenominator", "coverageBasisHash",
      "regressionChecksPassed", "contentHash", "signatureKeyId", "signature", "createdAt"
    ) VALUES (
      'report-1', 'smoke-project', 'run-1', 'snapshot-1', 'contract-1',
      'report-1-html', 'report-1-pdf', 'report-1-json', 1, 'verified',
      2, 2, 'basis:contract-1', true, 'hash:report-1', 'kms:key', 'signature-1', now()
    );
    RAISE EXCEPTION 'verified report accepted a missing in-scope requirement result';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "findings" (
  "id", "projectId", "runId", "contractId", "requirementId", "status",
  "summary", "isCoverageEligible", "evidenceHash", "createdAt"
) VALUES (
  'finding-2', 'smoke-project', 'run-1', 'contract-1', 'requirement-2',
  'verified', 'Old-link invalidation verified.', true, 'hash:finding-2', now()
);

INSERT INTO "reports" (
  "id", "projectId", "runId", "sourceSnapshotId", "contractId",
  "htmlArtifactId", "pdfArtifactId", "jsonArtifactId", "version", "kind",
  "coverageNumerator", "coverageDenominator", "coverageBasisHash",
  "regressionChecksPassed", "contentHash", "signatureKeyId", "signature", "createdAt"
) VALUES (
  'report-1', 'smoke-project', 'run-1', 'snapshot-1', 'contract-1',
  'report-1-html', 'report-1-pdf', 'report-1-json', 1, 'verified',
  2, 2, 'basis:contract-1', true, 'hash:report-1', 'kms:key', 'signature-1', now()
);

-- Owner-coherent report decisions and idempotency actors -----------------------------

DO $test$
BEGIN
  BEGIN
    INSERT INTO "report_decisions" (
      "id", "projectId", "reportId", "reviewerId", "decision", "createdAt"
    ) VALUES (
      'decision-outsider', 'smoke-project', 'report-1', 'smoke-outsider', 'approved', now()
    );
    RAISE EXCEPTION 'report decision accepted a non-owner reviewer';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "report_decisions" (
  "id", "projectId", "reportId", "reviewerId", "decision", "createdAt"
) VALUES (
  'decision-owner', 'smoke-project', 'report-1', 'smoke-owner', 'approved', now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "idempotency_records" (
      "id", "userId", "projectId", "scope", "key", "requestHash", "status",
      "revision", "lockedAt", "expiresAt", "createdAt", "updatedAt"
    ) VALUES (
      'idempotency-outsider', 'smoke-outsider', 'smoke-project', 'run.start',
      'outsider-key', 'hash:idempotency-outsider', 'in_progress', 0,
      now(), now() + interval '1 hour', now(), now()
    );
    RAISE EXCEPTION 'project idempotency accepted an outsider actor';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "idempotency_records" (
  "id", "userId", "projectId", "scope", "key", "requestHash", "status",
  "revision", "lockedAt", "expiresAt", "createdAt", "updatedAt"
) VALUES (
  'idempotency-owner', 'smoke-owner', 'smoke-project', 'run.start',
  'owner-key', 'hash:idempotency-owner', 'in_progress', 0,
  now(), now() + interval '1 hour', now(), now()
);

-- Applied fix and direct branch-drift reverification --------------------------------

INSERT INTO "artifacts" (
  "id", "projectId", "kind", "storageProvider", "storageBucket", "storageRegion",
  "storageKey", "contentType", "contentHash", "byteSize", "revision",
  "retentionUntil", "createdAt", "updatedAt"
) VALUES
  ('fix-patch', 'smoke-project', 'patch', 's3', 'smoke', 'us-east-1', 'smoke/fix.patch', 'text/x-diff', 'hash:fix-patch', 1, 0, now() + interval '90 days', now(), now()),
  ('fix-diff', 'smoke-project', 'diff', 's3', 'smoke', 'us-east-1', 'smoke/fix.diff', 'text/x-diff', 'hash:fix-diff', 1, 0, now() + interval '90 days', now(), now());

DO $test$
BEGIN
  BEGIN
    INSERT INTO "fix_attempts" (
      "id", "projectId", "runId", "baseSnapshotId", "approvedById",
      "patchArtifactId", "diffArtifactId", "version", "mode", "status", "revision",
      "proposal", "affectedFiles", "patchHash", "baseCommitSha", "approvedAt",
      "appliedAt", "completedAt", "createdAt", "updatedAt"
    ) VALUES (
      'fix-1', 'smoke-project', 'run-1', 'snapshot-1', 'smoke-outsider',
      'fix-patch', 'fix-diff', 1, 'patch_and_reverify', 'applied', 0,
      '{}'::jsonb, '["src/reset.ts"]'::jsonb, 'hash:fix-patch', repeat('a', 40),
      now(), now(), now(), now(), now()
    );
    RAISE EXCEPTION 'fix attempt accepted a non-owner approver';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "fix_attempts" (
  "id", "projectId", "runId", "baseSnapshotId", "approvedById",
  "patchArtifactId", "diffArtifactId", "version", "mode", "status", "revision",
  "proposal", "affectedFiles", "patchHash", "baseCommitSha", "approvedAt",
  "appliedAt", "completedAt", "createdAt", "updatedAt"
) VALUES (
  'fix-1', 'smoke-project', 'run-1', 'snapshot-1', 'smoke-owner',
  'fix-patch', 'fix-diff', 1, 'patch_and_reverify', 'applied', 0,
  '{}'::jsonb, '["src/reset.ts"]'::jsonb, 'hash:fix-patch', repeat('a', 40),
  now(), now(), now(), now(), now()
);

INSERT INTO "fix_attempt_requirements" (
  "projectId", "fixAttemptId", "requirementId", "findingId", "createdAt"
) VALUES
  ('smoke-project', 'fix-1', 'requirement-1', 'finding-1', now()),
  ('smoke-project', 'fix-1', 'requirement-2', 'finding-2', now());

DO $test$
BEGIN
  BEGIN
    INSERT INTO "verification_runs" (
      "id", "projectId", "sourceSnapshotId", "contractId", "planId",
      "generatedTestSetId", "previousRunId", "cancelledById", "version", "stage",
      "status", "revision", "coverageNumerator", "coverageDenominator",
      "coverageBasisHash", "regressionChecksPassed", "completedAt", "cancelledAt",
      "createdAt", "updatedAt"
    ) VALUES (
      'run-cancel-outsider', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-2',
      'test-set-2', 'run-1', 'smoke-outsider', 2, 'verify', 'cancelled', 0,
      0, 1, 'basis:cancelled', false, now(), now(), now(), now()
    );
    RAISE EXCEPTION 'run cancellation accepted a non-owner actor';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "verification_runs" (
  "id", "projectId", "sourceSnapshotId", "contractId", "planId",
  "generatedTestSetId", "previousRunId", "reverificationOfRunId",
  "originFixAttemptId", "reverificationAttempt", "version", "stage", "status",
  "revision", "runnerImageDigest", "coverageNumerator", "coverageDenominator",
  "coverageBasisHash", "existingTestsPassed", "existingTestsTotal",
  "generatedTestsPassed", "generatedTestsTotal", "regressionChecksPassed",
  "startedAt", "completedAt", "createdAt", "updatedAt"
) VALUES (
  'run-2', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-2',
  'test-set-2', 'run-1', 'run-1', 'fix-1', 1, 2, 'verify', 'succeeded', 0,
  'runner@sha256:two', 1, 1, 'basis:contract-2', 14, 14, 1, 1, true,
  now() - interval '90 seconds', now() - interval '1 minute', now(), now()
);

INSERT INTO "findings" (
  "id", "projectId", "runId", "contractId", "requirementId", "status",
  "summary", "isCoverageEligible", "evidenceHash", "createdAt"
) VALUES (
  'finding-3', 'smoke-project', 'run-2', 'contract-2', 'requirement-3',
  'verified', 'Single-use behavior reverified after drift.', true, 'hash:finding-3', now()
);

INSERT INTO "artifacts" (
  "id", "projectId", "kind", "storageProvider", "storageBucket", "storageRegion",
  "storageKey", "contentType", "contentHash", "byteSize", "revision",
  "retentionUntil", "createdAt", "updatedAt"
) VALUES
  ('report-2-html', 'smoke-project', 'report_html', 's3', 'smoke', 'us-east-1', 'smoke/report-2.html', 'text/html', 'hash:report-2-html', 1, 0, now() + interval '90 days', now(), now()),
  ('report-2-pdf', 'smoke-project', 'report_pdf', 's3', 'smoke', 'us-east-1', 'smoke/report-2.pdf', 'application/pdf', 'hash:report-2-pdf', 1, 0, now() + interval '90 days', now(), now()),
  ('report-2-json', 'smoke-project', 'report_json', 's3', 'smoke', 'us-east-1', 'smoke/report-2.json', 'application/json', 'hash:report-2-json', 1, 0, now() + interval '90 days', now(), now());

INSERT INTO "reports" (
  "id", "projectId", "runId", "sourceSnapshotId", "contractId", "fixAttemptId",
  "previousReportId", "htmlArtifactId", "pdfArtifactId", "jsonArtifactId",
  "version", "kind", "coverageNumerator", "coverageDenominator",
  "coverageBasisHash", "regressionChecksPassed", "contentHash", "signatureKeyId",
  "signature", "createdAt"
) VALUES (
  'report-2', 'smoke-project', 'run-2', 'snapshot-2', 'contract-2', 'fix-1',
  'report-1', 'report-2-html', 'report-2-pdf', 'report-2-json', 2, 'verified',
  1, 1, 'basis:contract-2', true, 'hash:report-2', 'kms:key', 'signature-2', now()
);

INSERT INTO "provenance_records" (
  "id", "projectId", "runId", "reportId", "kind", "afterCommitSha",
  "occurredAt", "createdAt"
) VALUES
  ('provenance-report-1', 'smoke-project', 'run-1', 'report-1', 'report_generation', repeat('c', 40), now() - interval '3 minutes', now()),
  ('provenance-report-2', 'smoke-project', 'run-2', 'report-2', 'report_generation', repeat('d', 40), now() - interval '45 seconds', now());

INSERT INTO "provenance_records" (
  "id", "projectId", "runId", "fixAttemptId", "kind", "patchHash",
  "beforeCommitSha", "afterCommitSha", "occurredAt", "createdAt"
) VALUES (
  'provenance-drift-patch', 'smoke-project', 'run-2', 'fix-1', 'patch_application',
  'hash:fix-patch', repeat('b', 40), repeat('d', 40),
  now() - interval '75 seconds', now()
);

-- Publication source/commit coherence in no-drift and drift paths -------------------

DO $test$
BEGIN
  BEGIN
    INSERT INTO "publications" (
      "id", "projectId", "reportId", "runId", "sourceConnectionId", "requestedById",
      "version", "kind", "status", "revision", "baseBranch", "expectedBaseSha",
      "checkedBaseSha", "verifiedCommitSha", "proposedBranch", "title", "bodyHash",
      "createdAt", "updatedAt"
    ) VALUES (
      'publication-wrong-github', 'smoke-project', 'report-1', 'run-1',
      'source-other', 'smoke-owner', 1, 'github_pull_request', 'draft', 0, 'main',
      repeat('a', 40), repeat('a', 40), repeat('c', 40), 'specproof/fix',
      'Verified fix', 'hash:body-wrong-github', now(), now()
    );
    RAISE EXCEPTION 'publication accepted a GitHub connection different from the run snapshot';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "publications" (
      "id", "projectId", "reportId", "runId", "sourceConnectionId", "requestedById",
      "version", "kind", "status", "revision", "baseBranch", "expectedBaseSha",
      "checkedBaseSha", "verifiedCommitSha", "proposedBranch", "title", "bodyHash",
      "createdAt", "updatedAt"
    ) VALUES (
      'publication-zip', 'smoke-project', 'report-1', 'run-1',
      'source-zip', 'smoke-owner', 1, 'github_pull_request', 'draft', 0, 'main',
      repeat('a', 40), repeat('a', 40), repeat('c', 40), 'specproof/fix',
      'Verified fix', 'hash:body-zip', now(), now()
    );
    RAISE EXCEPTION 'publication accepted a ZIP source connection';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "publications" (
      "id", "projectId", "reportId", "runId", "sourceConnectionId", "requestedById",
      "version", "kind", "status", "revision", "baseBranch", "expectedBaseSha",
      "checkedBaseSha", "verifiedCommitSha", "proposedBranch", "title", "bodyHash",
      "createdAt", "updatedAt"
    ) VALUES (
      'publication-wrong-base', 'smoke-project', 'report-1', 'run-1',
      'source-main', 'smoke-owner', 1, 'github_pull_request', 'draft', 0, 'main',
      repeat('b', 40), repeat('b', 40), repeat('c', 40), 'specproof/fix',
      'Verified fix', 'hash:body-wrong-base', now(), now()
    );
    RAISE EXCEPTION 'no-drift publication accepted commits different from its run snapshot';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "publications" (
  "id", "projectId", "reportId", "runId", "sourceConnectionId", "requestedById",
  "version", "kind", "status", "revision", "baseBranch", "expectedBaseSha",
  "checkedBaseSha", "verifiedCommitSha", "proposedBranch", "title", "bodyHash",
  "remoteBranch", "remotePullRequestId", "remotePullRequestNumber", "remoteUrl",
  "startedAt", "completedAt", "createdAt", "updatedAt"
) VALUES (
  'publication-1', 'smoke-project', 'report-1', 'run-1', 'source-main', 'smoke-owner',
  1, 'github_pull_request', 'succeeded', 0, 'main', repeat('a', 40), repeat('a', 40),
  repeat('c', 40), 'specproof/fix', 'Verified fix', 'hash:body-1', 'specproof/fix',
  'pr-101', 101, 'https://example.test/pull/101', now() - interval '2 minutes',
  now(), now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "publications" (
      "id", "projectId", "reportId", "runId", "sourceConnectionId",
      "previousPublicationId", "driftReverifiedRunId", "requestedById", "version",
      "kind", "status", "revision", "baseBranch", "expectedBaseSha", "checkedBaseSha",
      "verifiedCommitSha", "proposedBranch", "title", "bodyHash", "remoteBranch",
      "remotePullRequestId", "remotePullRequestNumber", "remoteUrl", "driftDetectedAt",
      "startedAt", "completedAt", "createdAt", "updatedAt"
    ) VALUES (
      'publication-2', 'smoke-project', 'report-2', 'run-2', 'source-main',
      'publication-1', 'run-2', 'smoke-outsider', 2, 'github_pull_request', 'succeeded',
      0, 'main', repeat('a', 40), repeat('b', 40), repeat('d', 40),
      'specproof/fix-drift', 'Verified drift fix', 'hash:body-2', 'specproof/fix-drift',
      'pr-102', 102, 'https://example.test/pull/102', now() - interval '2 minutes',
      now() - interval '90 seconds', now(), now(), now()
    );
    RAISE EXCEPTION 'verified publication accepted a non-owner requester';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "publications" (
  "id", "projectId", "reportId", "runId", "sourceConnectionId",
  "previousPublicationId", "driftReverifiedRunId", "requestedById", "version",
  "kind", "status", "revision", "baseBranch", "expectedBaseSha", "checkedBaseSha",
  "verifiedCommitSha", "proposedBranch", "title", "bodyHash", "remoteBranch",
  "remotePullRequestId", "remotePullRequestNumber", "remoteUrl", "driftDetectedAt",
  "startedAt", "completedAt", "createdAt", "updatedAt"
) VALUES (
  'publication-2', 'smoke-project', 'report-2', 'run-2', 'source-main',
  'publication-1', 'run-2', 'smoke-owner', 2, 'github_pull_request', 'succeeded',
  0, 'main', repeat('a', 40), repeat('b', 40), repeat('d', 40),
  'specproof/fix-drift', 'Verified drift fix', 'hash:body-2', 'specproof/fix-drift',
  'pr-102', 102, 'https://example.test/pull/102', now() - interval '2 minutes',
  now() - interval '90 seconds', now(), now(), now()
);

-- Terminal evidence and successful remote identity are frozen -----------------------

DO $test$
BEGIN
  BEGIN
    UPDATE "verification_runs"
      SET "runnerImageDigest" = 'runner@sha256:mutated',
          "revision" = "revision" + 1,
          "updatedAt" = now()
      WHERE "id" = 'run-1';
    RAISE EXCEPTION 'terminal run accepted an evidence mutation';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    UPDATE "publications"
      SET "remoteUrl" = 'https://example.test/pull/changed',
          "revision" = "revision" + 1,
          "updatedAt" = now()
      WHERE "id" = 'publication-1';
    RAISE EXCEPTION 'successful publication accepted a remote identity mutation';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN
    NULL;
  END;
END
$test$;

-- Reverification attempts remain sequential; a nonterminal run may transition once -

DO $test$
BEGIN
  BEGIN
    INSERT INTO "verification_runs" (
      "id", "projectId", "sourceSnapshotId", "contractId", "planId",
      "generatedTestSetId", "previousRunId", "reverificationOfRunId",
      "originFixAttemptId", "reverificationAttempt", "version", "stage", "status",
      "revision", "coverageNumerator", "coverageDenominator", "coverageBasisHash",
      "regressionChecksPassed", "completedAt", "createdAt", "updatedAt"
    ) VALUES (
      'run-reverification-gap', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-2',
      'test-set-2', 'run-2', 'run-1', 'fix-1', 3, 3, 'verify', 'succeeded', 0,
      1, 1, 'basis:gap', true, now(), now(), now()
    );
    RAISE EXCEPTION 'reverification accepted a non-sequential attempt number';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "verification_runs" (
  "id", "projectId", "sourceSnapshotId", "contractId", "planId",
  "generatedTestSetId", "previousRunId", "cancelledById", "version", "stage",
  "status", "revision", "createdAt", "updatedAt"
) VALUES (
  'run-3', 'smoke-project', 'snapshot-2', 'contract-2', 'plan-2',
  'test-set-2', 'run-2', 'smoke-owner', 3, 'verify', 'running', 0, now(), now()
);

UPDATE "verification_runs"
  SET "status" = 'cancelled',
      "coverageNumerator" = 0,
      "coverageDenominator" = 1,
      "coverageBasisHash" = 'basis:cancelled-owner',
      "regressionChecksPassed" = false,
      "completedAt" = now(),
      "cancelledAt" = now(),
      "revision" = 1,
      "updatedAt" = now()
  WHERE "id" = 'run-3';

-- Live runtime durable state -------------------------------------------------------

INSERT INTO "github_installations" (
  "id", "ownerId", "externalInstallationId", "accountLogin", "accountType",
  "repositorySelection", "permissions", "status", "revision", "createdAt", "updatedAt"
) VALUES (
  'installation-1', 'smoke-owner', '9001', 'specproof', 'organization',
  'selected', '{"contents":"write","metadata":"read"}'::jsonb, 'active', 0, now(), now()
);

INSERT INTO "projects" (
  "id", "ownerId", "slug", "name", "revision", "createdAt", "updatedAt"
) VALUES (
  'smoke-outsider-project', 'smoke-outsider', 'outsider-project', 'Outsider project', 0, now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "upload_sessions" (
      "id", "projectId", "ownerId", "fileName", "contentType", "storageBucket",
      "storageKey", "uploadId", "expectedSizeBytes", "status", "revision",
      "expiresAt", "createdAt", "updatedAt"
    ) VALUES (
      'upload-cross-owner', 'smoke-project', 'smoke-outsider', 'source.zip',
      'application/zip', 'smoke', 'uploads/cross-owner.zip', 'multipart-cross-owner',
      1024, 'initiated', 0, now() + interval '1 hour', now(), now()
    );
    RAISE EXCEPTION 'upload session accepted a project owned by another user';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    INSERT INTO "upload_sessions" (
      "id", "projectId", "ownerId", "fileName", "contentType", "storageBucket",
      "storageKey", "uploadId", "expectedSizeBytes", "status", "revision",
      "expiresAt", "createdAt", "updatedAt"
    ) VALUES (
      'upload-invalid-completion', 'smoke-project', 'smoke-owner', 'source.zip',
      'application/zip', 'smoke', 'uploads/invalid-completion.zip',
      'multipart-invalid-completion', 1024, 'completed', 0,
      now() + interval '1 hour', now(), now()
    );
    RAISE EXCEPTION 'completed upload accepted missing digest, size, and timestamp';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "upload_sessions" (
  "id", "projectId", "ownerId", "fileName", "contentType", "storageBucket",
  "storageKey", "uploadId", "expectedSizeBytes", "status", "revision",
  "expiresAt", "createdAt", "updatedAt"
) VALUES (
  'upload-valid', 'smoke-project', 'smoke-owner', 'source.zip', 'application/zip',
  'smoke', 'uploads/valid.zip', 'multipart-valid', 1024, 'initiated', 0,
  now() + interval '1 hour', now(), now()
);

UPDATE "upload_sessions"
  SET "status" = 'uploading', "revision" = 1, "updatedAt" = now()
  WHERE "id" = 'upload-valid';
UPDATE "upload_sessions"
  SET "status" = 'completed', "completedDigest" = repeat('a', 64),
      "completedSizeBytes" = 1024, "completedAt" = now(),
      "revision" = 2, "updatedAt" = now()
  WHERE "id" = 'upload-valid';

INSERT INTO "webhook_deliveries" (
  "id", "githubDeliveryId", "eventName", "payloadHash", "installationId",
  "status", "receivedAt", "processedAt"
) VALUES (
  'delivery-valid', 'delivery-9001', 'installation', repeat('b', 64),
  'installation-1', 'succeeded', now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "webhook_deliveries" (
      "id", "githubDeliveryId", "eventName", "payloadHash", "status", "receivedAt"
    ) VALUES (
      'delivery-duplicate', 'delivery-9001', 'installation', repeat('c', 64),
      'received', now()
    );
    RAISE EXCEPTION 'webhook delivery replay protection accepted a duplicate delivery ID';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END
$test$;

INSERT INTO "workflow_phase_attempts" (
  "id", "projectId", "runId", "phase", "attempt", "status", "inputDigest",
  "outputDigest", "runnerImageDigest", "queuedAt", "startedAt", "completedAt",
  "createdAt", "updatedAt"
) VALUES (
  'phase-valid', 'smoke-project', 'run-1', 'execute-tests', 0, 'succeeded',
  repeat('d', 64), repeat('e', 64), 'runner@sha256:one', now(), now(), now(), now(), now()
);

DO $test$
BEGIN
  BEGIN
    INSERT INTO "workflow_phase_attempts" (
      "id", "projectId", "runId", "phase", "attempt", "status", "inputDigest",
      "queuedAt", "createdAt", "updatedAt"
    ) VALUES (
      'phase-mismatched-run', 'smoke-outsider-project', 'run-1', 'execute-tests', 1,
      'queued', repeat('f', 64), now(), now(), now()
    );
    RAISE EXCEPTION 'phase attempt accepted a run from another project';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$test$;

DO $test$
BEGIN
  BEGIN
    UPDATE "workflow_phase_attempts"
      SET "outputDigest" = repeat('0', 64), "updatedAt" = now()
      WHERE "id" = 'phase-valid';
    RAISE EXCEPTION 'terminal phase attempt accepted an evidence mutation';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$test$;

-- Preserve the pre-existing revision and append-only guarantees in the full graph. --

DO $test$
BEGIN
  BEGIN
    UPDATE "users" SET "name" = 'stale write' WHERE "id" = 'smoke-owner';
    RAISE EXCEPTION 'revision trigger accepted an update without a revision increment';
  EXCEPTION WHEN serialization_failure THEN
    NULL;
  END;
END
$test$;

INSERT INTO "audit_events" (
  "actorType", "action", "entityType", "entityId", "outcome", "occurredAt"
) VALUES (
  'system', 'migration.smoke', 'test', 'migration-smoke', 'succeeded', now()
);

DO $test$
BEGIN
  BEGIN
    UPDATE "audit_events"
      SET "action" = 'migration.smoke.modified'
      WHERE "entityId" = 'migration-smoke';
    RAISE EXCEPTION 'append-only audit trigger accepted an update';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN
    NULL;
  END;
END
$test$;

ROLLBACK;
