import { describe, expect, it } from 'vitest';

import {
  BranchDriftStateSchema,
  PublicationRequestSchema,
  type ArtifactReference,
} from '../src/index.js';

const hash = 'a'.repeat(64);
const commit = 'b'.repeat(40);
const driftedCommit = 'c'.repeat(40);
const unrelatedCommit = 'd'.repeat(40);

describe('verified publication boundary', () => {
  it('requires an approved, fully verified report', () => {
    const request = publicationRequest();

    expect(PublicationRequestSchema.safeParse(request).success).toBe(true);
    expect(
      PublicationRequestSchema.safeParse({
        ...request,
        report: { ...request.report, approvalStatus: 'draft' },
      }).success,
    ).toBe(false);
    expect(
      PublicationRequestSchema.safeParse({
        ...request,
        report: {
          ...request.report,
          kind: 'partial',
          coverage: {
            verified: 2,
            totalInScope: 4,
            uncovered: 2,
            percentage: 50,
            isFullyCovered: false,
          },
        },
      }).success,
    ).toBe(false);
  });

  it('encodes drift as reapply plus full-reverification work and blocks publication', () => {
    const drift = BranchDriftStateSchema.parse({
      status: 'detected',
      expectedBaseSha: commit,
      actualBaseSha: driftedCommit,
      requiredActions: ['reapply_patch', 'full_reverification'],
      verifiedPublicationAllowed: false,
    });

    expect(drift.requiredActions).toEqual(['reapply_patch', 'full_reverification']);
    expect(
      PublicationRequestSchema.safeParse({ ...publicationRequest(), driftState: drift }).success,
    ).toBe(false);
  });

  it('allows publication after drift records patch reapplication and full reverification', () => {
    const request = publicationRequest();
    const driftState = {
      status: 'resolved',
      expectedBaseSha: commit,
      actualBaseSha: driftedCommit,
      patchReapplicationRunId: 'run-reapply-1',
      fullReverificationRunId: 'run-reverify-1',
      reverifiedReportId: request.report.id,
      verifiedPublicationAllowed: true,
    } as const;

    expect(
      PublicationRequestSchema.safeParse({
        ...request,
        publication: { ...request.publication, currentBaseSha: driftedCommit },
        driftState,
      }).success,
    ).toBe(true);
  });

  it('rejects an arbitrary equal SHA pair unrelated to the publication base check', () => {
    const request = publicationRequest();

    expect(
      PublicationRequestSchema.safeParse({
        ...request,
        driftState: {
          status: 'clear',
          expectedBaseSha: unrelatedCommit,
          actualBaseSha: unrelatedCommit,
          verifiedPublicationAllowed: true,
        },
      }).success,
    ).toBe(false);
  });
});

function publicationRequest() {
  return {
    authorization: {
      userId: 'user-1',
      projectId: 'project-1',
      permissions: ['publish'],
    },
    idempotencyKey: 'publish-1',
    expectedVersion: 1,
    publication: {
      ...metadata('publication-1', 'publication'),
      reportId: 'report-1',
      status: 'draft',
      repository: 'jayesh/sample-auth-app',
      baseBranch: 'main',
      checkedBaseSha: commit,
      currentBaseSha: commit,
      verifiedCommitSha: commit,
      proposedBranch: 'specproof/verify-password-reset',
      pullRequestNumber: null,
      pullRequestUrl: null,
    },
    report: {
      ...metadata('report-1', 'report'),
      runId: 'run-1',
      kind: 'verified',
      approvalStatus: 'approved',
      confirmedInScopeRequirementIds: ['r1', 'r2', 'r3', 'r4'],
      coverage: {
        verified: 4,
        totalInScope: 4,
        uncovered: 0,
        percentage: 100,
        isFullyCovered: true,
      },
      regressionsPassed: true,
      requirementResults: ['r1', 'r2', 'r3', 'r4'].map(verifiedResult),
      html: artifact('report_html', 'html'),
      pdf: artifact('report_pdf', 'pdf'),
      signedJson: artifact('report_json', 'json'),
      approvedAt: '2026-07-17T10:00:00.000Z',
    },
    patch: artifact('patch', 'patch'),
    driftState: {
      status: 'clear',
      expectedBaseSha: commit,
      actualBaseSha: commit,
      verifiedPublicationAllowed: true,
    },
  } as const;
}

function verifiedResult(requirementId: string) {
  return {
    requirementId,
    status: 'verified',
    summary: `${requirementId} passed an executed acceptance test.`,
    evidence: [
      {
        id: `evidence-${requirementId}`,
        kind: 'generated_test',
        artifact: artifact('evidence', `evidence-${requirementId}`),
        summary: 'Generated acceptance test passed.',
        executed: true,
      },
    ],
  } as const;
}

function artifact(kind: ArtifactReference['kind'], artifactId: string): ArtifactReference {
  return {
    artifactId,
    kind,
    bucket: 'specproof-artifacts',
    key: `runs/run-1/${artifactId}`,
    sha256: hash,
    sizeBytes: 100,
    mediaType: 'application/octet-stream',
  };
}

function metadata(id: string, artifactType: 'publication' | 'report') {
  return {
    id,
    artifactType,
    projectId: 'project-1',
    version: 1,
    createdAt: '2026-07-17T10:00:00.000Z',
    createdByUserId: 'user-1',
    supersedesArtifactId: null,
    contentHash: hash,
    provenanceId: 'provenance-1',
  } as const;
}
