import { describe, expect, it } from 'vitest';

import {
  MutationRequestEnvelopeSchema,
  VersionedArtifactMetadataSchema,
  VersionConflictError,
  assertExpectedVersion,
  getInvalidatedArtifactKinds,
  getRequiredPredecessorKinds,
  planVersionFork,
  validateVersionLineage,
} from '../src/index.js';

describe('artifact invalidation', () => {
  it('invalidates every downstream artifact after a source change', () => {
    expect(getInvalidatedArtifactKinds('source_snapshot')).toEqual([
      'intent_contract',
      'verification_plan',
      'generated_test_set',
      'run',
      'fix_attempt',
      'report',
      'publication',
    ]);
  });

  it('keeps source and contract evidence intact after an Intent edit', () => {
    const fork = planVersionFork({
      stage: 'intent',
      currentVersion: 3,
      expectedVersion: 3,
      predecessorArtifactId: 'contract-v3',
    });

    expect(fork).toEqual({
      stage: 'intent',
      changedArtifact: 'intent_contract',
      currentVersion: 3,
      expectedVersion: 3,
      nextVersion: 4,
      supersedesArtifactId: 'contract-v3',
      invalidatedArtifacts: [
        'verification_plan',
        'generated_test_set',
        'run',
        'fix_attempt',
        'report',
        'publication',
      ],
      preservesPriorEvidence: true,
    });
    expect(fork.invalidatedArtifacts).not.toContain('source_snapshot');
    expect(fork.invalidatedArtifacts).not.toContain('intent_contract');
  });

  it('rejects invalid version numbers', () => {
    expect(() =>
      planVersionFork({
        stage: 'project',
        currentVersion: 0,
        expectedVersion: 0,
        predecessorArtifactId: 'source-v0',
      }),
    ).toThrow(RangeError);
    expect(() =>
      planVersionFork({
        stage: 'plan',
        currentVersion: 2,
        expectedVersion: 1,
        predecessorArtifactId: 'plan-v2',
      }),
    ).toThrow(VersionConflictError);
    expect(() =>
      planVersionFork({
        stage: 'plan',
        currentVersion: 2,
        expectedVersion: 2,
        predecessorArtifactId: '',
      }),
    ).toThrow();
  });

  it('defines deterministic predecessor requirements', () => {
    expect(getRequiredPredecessorKinds('source_snapshot')).toEqual([]);
    expect(getRequiredPredecessorKinds('run')).toEqual([
      'source_snapshot',
      'intent_contract',
      'verification_plan',
      'generated_test_set',
    ]);
    expect(getRequiredPredecessorKinds('publication')).toEqual(['report']);
  });

  it('enforces optimistic expected-version checks', () => {
    expect(() => assertExpectedVersion(4, 4)).not.toThrow();
    expect(() => assertExpectedVersion(5, 4)).toThrow(VersionConflictError);
  });

  it('enforces non-destructive version lineage', () => {
    expect(() => validateVersionLineage({ version: 1, supersedesArtifactId: null })).not.toThrow();
    expect(() =>
      validateVersionLineage({ version: 2, supersedesArtifactId: 'contract-v1' }),
    ).not.toThrow();
    expect(() => validateVersionLineage({ version: 2, supersedesArtifactId: null })).toThrow();
  });

  it('enforces version lineage at the schema boundary', () => {
    const metadata = {
      id: 'contract-v2',
      projectId: 'project-1',
      version: 2,
      createdAt: '2026-07-17T10:00:00.000Z',
      createdByUserId: 'user-1',
      supersedesArtifactId: null,
      contentHash: 'a'.repeat(64),
      provenanceId: 'provenance-1',
    };

    expect(VersionedArtifactMetadataSchema.safeParse(metadata).success).toBe(false);
    expect(
      VersionedArtifactMetadataSchema.safeParse({
        ...metadata,
        supersedesArtifactId: 'contract-v1',
      }).success,
    ).toBe(true);
  });

  it('requires authorization, idempotency, and expected version on mutations', () => {
    const valid = {
      authorization: {
        userId: 'user-1',
        projectId: 'project-1',
        permissions: ['write'],
      },
      idempotencyKey: 'mutation-123',
      expectedVersion: 3,
    };

    expect(MutationRequestEnvelopeSchema.safeParse(valid).success).toBe(true);
    expect(
      MutationRequestEnvelopeSchema.safeParse({
        authorization: valid.authorization,
        expectedVersion: 3,
      }).success,
    ).toBe(false);
  });
});
