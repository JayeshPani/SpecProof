import type { ArtifactReference, PublicationRequest, Report } from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import { assessPublication } from '../src/index.js';

const sha = (value: string) => value.repeat(40).slice(0, 40);
const artifact = (kind: ArtifactReference['kind'], id: string): ArtifactReference => ({
  artifactId: id,
  kind,
  bucket: 'specproof',
  key: id,
  sha256: 'a'.repeat(64),
  sizeBytes: 1,
  mediaType: 'application/octet-stream',
});
const evidence = artifact('evidence', 'evidence');
const reportArtifact = (kind: 'report_html' | 'report_pdf' | 'report_json') => artifact(kind, kind);

const report: Report = {
  id: 'report-1',
  projectId: 'project-1',
  version: 1,
  createdAt: '2026-07-17T12:00:00.000Z',
  createdByUserId: 'user-1',
  supersedesArtifactId: null,
  contentHash: 'a'.repeat(64),
  provenanceId: 'provenance-1',
  artifactType: 'report',
  runId: 'run-1',
  kind: 'verified',
  approvalStatus: 'approved',
  confirmedInScopeRequirementIds: ['REQ-01'],
  coverage: {
    verified: 1,
    totalInScope: 1,
    uncovered: 0,
    percentage: 100,
    isFullyCovered: true,
  },
  regressionsPassed: true,
  requirementResults: [
    {
      requirementId: 'REQ-01',
      status: 'verified',
      summary: 'Executed evidence passed',
      evidence: [
        {
          id: 'evidence-1',
          kind: 'runtime',
          artifact: evidence,
          summary: 'Executed',
          executed: true,
        },
      ],
    },
  ],
  html: reportArtifact('report_html'),
  pdf: reportArtifact('report_pdf'),
  signedJson: reportArtifact('report_json'),
  approvedAt: '2026-07-17T12:01:00.000Z',
};

const request = (): PublicationRequest => ({
  authorization: {
    userId: 'user-1',
    projectId: 'project-1',
    permissions: ['read', 'write', 'publish'],
  },
  idempotencyKey: 'publish-1',
  expectedVersion: 0,
  publication: {
    id: 'publication-1',
    projectId: 'project-1',
    version: 1,
    createdAt: '2026-07-17T12:02:00.000Z',
    createdByUserId: 'user-1',
    supersedesArtifactId: null,
    contentHash: 'b'.repeat(64),
    provenanceId: 'provenance-1',
    artifactType: 'publication',
    reportId: 'report-1',
    status: 'queued',
    repository: 'jayesh/sample-auth-app',
    baseBranch: 'feature/password-reset',
    checkedBaseSha: sha('a'),
    currentBaseSha: sha('a'),
    verifiedCommitSha: sha('b'),
    proposedBranch: 'specproof/verify-password-reset',
    pullRequestNumber: null,
    pullRequestUrl: null,
  },
  report,
  patch: artifact('patch', 'patch'),
  driftState: {
    status: 'clear',
    expectedBaseSha: sha('a'),
    actualBaseSha: sha('a'),
    verifiedPublicationAllowed: true,
  },
});

describe('publication guard', () => {
  it('allows only an explicitly confirmed GitHub publication pinned to the verified source', () => {
    expect(
      assessPublication({
        request: request(),
        userConfirmed: true,
        sourceKind: 'github',
        selectedRepository: 'jayesh/sample-auth-app',
        verifiedRepository: 'jayesh/sample-auth-app',
        selectedSourceConnectionId: 'connection-1',
        verifiedSourceConnectionId: 'connection-1',
        verifiedSourceSha: sha('a'),
      }),
    ).toEqual({ action: 'create', idempotencyKey: 'publish-1' });
  });

  it.each([
    ['unconfirmed', { userConfirmed: false }],
    ['non-GitHub', { sourceKind: 'zip' }],
    ['other connection', { selectedSourceConnectionId: 'connection-2' }],
    ['other SHA', { verifiedSourceSha: sha('c') }],
  ])('blocks %s publication attempts', (_label, override) => {
    expect(() =>
      assessPublication({
        request: request(),
        userConfirmed: true,
        sourceKind: 'github',
        selectedRepository: 'jayesh/sample-auth-app',
        verifiedRepository: 'jayesh/sample-auth-app',
        selectedSourceConnectionId: 'connection-1',
        verifiedSourceConnectionId: 'connection-1',
        verifiedSourceSha: sha('a'),
        ...override,
      }),
    ).toThrow();
  });

  it('returns an existing PR for an idempotent retry and rejects key reuse for another request', () => {
    const base = {
      request: request(),
      userConfirmed: true,
      sourceKind: 'github' as const,
      selectedRepository: 'jayesh/sample-auth-app',
      verifiedRepository: 'jayesh/sample-auth-app',
      selectedSourceConnectionId: 'connection-1',
      verifiedSourceConnectionId: 'connection-1',
      verifiedSourceSha: sha('a'),
    };
    expect(
      assessPublication({
        ...base,
        existing: {
          idempotencyKey: 'publish-1',
          publicationId: 'publication-1',
          pullRequestUrl: 'https://github.com/jayesh/sample-auth-app/pull/42',
        },
      }),
    ).toMatchObject({ action: 'reuse', pullRequestUrl: expect.stringContaining('/pull/42') });
    expect(() =>
      assessPublication({
        ...base,
        existing: {
          idempotencyKey: 'publish-1',
          publicationId: 'another-publication',
          pullRequestUrl: 'https://github.com/jayesh/sample-auth-app/pull/42',
        },
      }),
    ).toThrow(/idempotency/i);
  });

  it('requires patch reapplication and full reverification at a drifted base SHA', () => {
    const driftedRequest: PublicationRequest = {
      ...request(),
      publication: {
        ...request().publication,
        currentBaseSha: sha('c'),
      },
      driftState: {
        status: 'resolved',
        expectedBaseSha: sha('a'),
        actualBaseSha: sha('c'),
        patchReapplicationRunId: 'patch-reapply-1',
        fullReverificationRunId: 'reverify-1',
        reverifiedReportId: 'report-1',
        verifiedPublicationAllowed: true,
      },
    };
    const input = {
      request: driftedRequest,
      userConfirmed: true,
      sourceKind: 'github' as const,
      selectedRepository: 'jayesh/sample-auth-app',
      verifiedRepository: 'jayesh/sample-auth-app',
      selectedSourceConnectionId: 'connection-1',
      verifiedSourceConnectionId: 'connection-1',
      verifiedSourceSha: sha('a'),
    };

    expect(() => assessPublication(input)).toThrow(/full reverification/i);
    expect(assessPublication({ ...input, reverifiedSourceSha: sha('c') })).toEqual({
      action: 'create',
      idempotencyKey: 'publish-1',
    });
  });
});
