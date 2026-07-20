import type { ArtifactReference, PublicationRequest, Report } from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import {
  GitHubPublisherError,
  createGitHubPublisher,
  type GitDataPort,
  type GitHubPublicationInput,
  type InstallationPermissionPort,
  type PublicationEvidencePort,
  type VerifiedPublicationEvidence,
} from '../src/index.js';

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

const report = (): Report => ({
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
          artifact: artifact('evidence', 'evidence'),
          summary: 'Executed',
          executed: true,
        },
      ],
    },
  ],
  html: artifact('report_html', 'report-html'),
  pdf: artifact('report_pdf', 'report-pdf'),
  signedJson: artifact('report_json', 'report-json'),
  approvedAt: '2026-07-17T12:01:00.000Z',
});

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
    proposedBranch: 'specproof/password-reset/run-1',
    pullRequestNumber: null,
    pullRequestUrl: null,
  },
  report: report(),
  patch: artifact('patch', 'patch'),
  driftState: {
    status: 'clear',
    expectedBaseSha: sha('a'),
    actualBaseSha: sha('a'),
    verifiedPublicationAllowed: true,
  },
});

function input(overrides: Partial<GitHubPublicationInput> = {}): GitHubPublicationInput {
  return {
    request: request(),
    userConfirmed: true,
    sourceKind: 'github',
    selectedRepository: 'jayesh/sample-auth-app',
    verifiedRepository: 'jayesh/sample-auth-app',
    selectedSourceConnectionId: 'connection-1',
    verifiedSourceConnectionId: 'connection-1',
    verifiedSourceSha: sha('a'),
    installationId: 'installation-1',
    projectSlug: 'password-reset',
    runId: 'run-1',
    expectedTreeSha: sha('c'),
    verifiedBaseTreeSha: sha('f'),
    approvedPaths: ['src/reset.ts'],
    operations: [
      {
        kind: 'upsert',
        path: 'src/reset.ts',
        content: 'export const fixed = true;\n',
        expectedBaseBlobSha: sha('d'),
      },
    ],
    reportUrl: 'https://specproof.example/reports/report-1',
    signedEvidenceDigest: 'a'.repeat(64),
    commands: ['pnpm test', 'pnpm vitest run tests/reset.test.ts'],
    ...overrides,
  };
}

const verifiedEvidence = (): VerifiedPublicationEvidence => ({
  signatureVerified: true,
  signedJsonSha256: 'a'.repeat(64),
  reportId: 'report-1',
  reportUrl: 'https://specproof.example/reports/report-1',
  reportBasisSha256: '0'.repeat(64),
  publicationBasisSha256: '0'.repeat(64),
  commands: ['pnpm test', 'pnpm vitest run tests/reset.test.ts'],
});

const expectedBody = () =>
  [
    '## Verified by SpecProof',
    '',
    'Coverage: 100% (1/1)',
    'Regressions: passed',
    'Report: https://specproof.example/reports/report-1',
    `Signed evidence SHA-256: ${'a'.repeat(64)}`,
    '',
    'Exact verification commands:',
    '<ol><li><code>pnpm test</code></li><li><code>pnpm vitest run tests/reset.test.ts</code></li></ol>',
  ].join('\n');

function harness() {
  const calls: Array<{ method: string; input: unknown }> = [];
  const permissions: InstallationPermissionPort = {
    async check(input) {
      calls.push({ method: 'permission', input });
      return {
        repository: 'jayesh/sample-auth-app',
        canReadContents: true,
        canWriteContents: true,
        canWritePullRequests: true,
      };
    },
  };
  const evidence: PublicationEvidencePort = {
    async verify(input) {
      calls.push({ method: 'evidence', input });
      return {
        ...verifiedEvidence(),
        reportBasisSha256: input.expectedReportBasisSha256,
        publicationBasisSha256: input.expectedPublicationBasisSha256,
      };
    },
  };
  const git: GitDataPort = {
    async getBaseRef(input) {
      calls.push({ method: 'base', input });
      return {
        repository: input.repository,
        branch: input.branch,
        commitSha: sha('a'),
        treeSha: sha('f'),
      };
    },
    async getBranch(input) {
      calls.push({ method: 'branch', input });
      return null;
    },
    async getPath(input) {
      calls.push({ method: 'path', input });
      return input.path.startsWith('tests/')
        ? { kind: 'missing' }
        : { kind: 'file', blobSha: sha('d'), mode: '100644' };
    },
    async createBlob(input) {
      calls.push({ method: 'blob', input });
      return { blobSha: sha('e') };
    },
    async createTree(input) {
      calls.push({ method: 'tree', input });
      return { treeSha: sha('c') };
    },
    async createCommit(input) {
      calls.push({ method: 'commit', input });
      return { commitSha: sha('b') };
    },
    async createRef(input) {
      calls.push({ method: 'ref', input });
      return { status: 'created' };
    },
    async findPullRequest(input) {
      calls.push({ method: 'find-pr', input });
      return null;
    },
    async openPullRequest(input) {
      calls.push({ method: 'open-pr', input });
      return {
        status: 'opened',
        pullRequest: {
          number: 42,
          url: 'https://github.com/jayesh/sample-auth-app/pull/42',
          headBranch: input.headBranch,
          baseBranch: input.baseBranch,
          headCommitSha: sha('b'),
          title: input.title,
          body: input.body,
        },
      };
    },
  };
  return {
    calls,
    permissions,
    evidence,
    git,
    publisher: createGitHubPublisher({ permissions, evidence, git }),
  };
}

describe('live GitHub publisher', () => {
  it.each([
    ['unconfirmed', { userConfirmed: false }],
    ['ZIP source', { sourceKind: 'zip' as const }],
  ])('runs the existing publication guard before remote access: %s', async (_label, override) => {
    const test = harness();
    await expect(test.publisher.publish(input(override))).rejects.toMatchObject({
      code: 'guard_rejected',
    });
    expect(test.calls).toEqual([]);
  });

  it('maps permission failures to a safe error without leaking credentials', async () => {
    const test = harness();
    test.permissions.check = async () => {
      throw new Error('installation token ghp_secret credential');
    };
    const result = test.publisher.publish(input());
    await expect(result).rejects.toEqual(
      expect.objectContaining({
        code: 'permission_unavailable',
        message: 'GitHub installation permissions could not be verified',
      }),
    );
    await expect(result).rejects.not.toThrow(/ghp_|secret|credential|token/i);
  });

  it('returns typed drift before any Git write', async () => {
    const test = harness();
    test.git.getBaseRef = async (value) => {
      test.calls.push({ method: 'base', input: value });
      return {
        repository: value.repository,
        branch: value.branch,
        commitSha: sha('9'),
        treeSha: sha('f'),
      };
    };
    await expect(test.publisher.publish(input())).resolves.toEqual({
      status: 'drifted',
      repository: 'jayesh/sample-auth-app',
      branch: 'feature/password-reset',
      expectedBaseSha: sha('a'),
      actualBaseSha: sha('9'),
    });
    expect(test.calls.map((call) => call.method)).toEqual(['evidence', 'permission', 'base']);
  });

  it.each([
    [
      'absolute path',
      { operations: [{ kind: 'upsert', path: '/tmp/x', content: 'x', expectedBaseBlobSha: null }] },
    ],
    [
      'parent path',
      { operations: [{ kind: 'upsert', path: '../x', content: 'x', expectedBaseBlobSha: null }] },
    ],
    [
      'Windows drive',
      { operations: [{ kind: 'upsert', path: 'C:\\x', content: 'x', expectedBaseBlobSha: null }] },
    ],
    [
      'UNC path',
      {
        operations: [
          { kind: 'upsert', path: '\\\\host\\x', content: 'x', expectedBaseBlobSha: null },
        ],
      },
    ],
    [
      'normalized UNC path',
      {
        approvedPaths: ['\uFF3C\uFF3Chost\uFF3Cx'],
        operations: [
          {
            kind: 'upsert',
            path: '\uFF3C\uFF3Chost\uFF3Cx',
            content: 'x',
            expectedBaseBlobSha: null,
          },
        ],
      },
    ],
    [
      'binary content',
      {
        operations: [
          { kind: 'upsert', path: 'src/reset.ts', content: 'x\0y', expectedBaseBlobSha: sha('d') },
        ],
      },
    ],
    [
      'unapproved path',
      {
        operations: [
          { kind: 'upsert', path: 'src/other.ts', content: 'x', expectedBaseBlobSha: null },
        ],
      },
    ],
    [
      'case-aliased unapproved path',
      {
        operations: [
          { kind: 'upsert', path: 'SRC/reset.ts', content: 'x', expectedBaseBlobSha: sha('d') },
        ],
      },
    ],
    ['force update', { force: true }],
    ['wrong branch', { projectSlug: 'other' }],
  ])('rejects invalid publication input before Git writes: %s', async (_label, override) => {
    const test = harness();
    await expect(
      test.publisher.publish(input(override as Partial<GitHubPublicationInput>)),
    ).rejects.toBeInstanceOf(GitHubPublisherError);
    expect(
      test.calls.some((call) => ['blob', 'tree', 'commit', 'ref', 'open-pr'].includes(call.method)),
    ).toBe(false);
  });

  it('rejects duplicate normalized paths, links, and base-blob mismatches', async () => {
    const duplicates = harness();
    await expect(
      duplicates.publisher.publish(
        input({
          approvedPaths: ['Src/reset.ts', 'src/./reset.ts'],
          operations: [
            { kind: 'upsert', path: 'Src/reset.ts', content: 'one', expectedBaseBlobSha: sha('d') },
            {
              kind: 'upsert',
              path: 'src/./reset.ts',
              content: 'two',
              expectedBaseBlobSha: sha('d'),
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: 'invalid_input' });

    for (const remotePath of [
      { kind: 'symlink' as const, blobSha: sha('d') },
      { kind: 'file' as const, blobSha: sha('9'), mode: '100644' as const },
    ]) {
      const test = harness();
      test.git.getPath = async (value) => {
        test.calls.push({ method: 'path', input: value });
        return remotePath;
      };
      await expect(test.publisher.publish(input())).rejects.toMatchObject({
        code: remotePath.kind === 'symlink' ? 'invalid_input' : 'base_blob_mismatch',
      });
      expect(test.calls.some((call) => call.method === 'blob')).toBe(false);
    }
  });

  it('binds the PR digest and commands to signature-verified report evidence', async () => {
    const wrongDigest = harness();
    await expect(
      wrongDigest.publisher.publish(input({ signedEvidenceDigest: 'e'.repeat(64) })),
    ).rejects.toMatchObject({ code: 'integrity_mismatch' });
    expect(wrongDigest.calls).toEqual([]);

    const wrongCommands = harness();
    await expect(
      wrongCommands.publisher.publish(input({ commands: ['npm test'] })),
    ).rejects.toMatchObject({ code: 'integrity_mismatch' });
    expect(wrongCommands.calls.map((call) => call.method)).toEqual(['evidence']);

    const wrongReport = harness();
    wrongReport.evidence.verify = async (value) => {
      wrongReport.calls.push({ method: 'evidence', input: value });
      return { ...verifiedEvidence(), reportUrl: 'https://attacker.invalid/report' };
    };
    await expect(wrongReport.publisher.publish(input())).rejects.toMatchObject({
      code: 'integrity_mismatch',
    });
    expect(wrongReport.calls.map((call) => call.method)).toEqual(['evidence']);

    for (const mismatchedBasis of ['report', 'publication'] as const) {
      const substituted = harness();
      substituted.evidence.verify = async (value) => {
        substituted.calls.push({ method: 'evidence', input: value });
        return {
          ...verifiedEvidence(),
          reportBasisSha256:
            mismatchedBasis === 'report' ? '9'.repeat(64) : value.expectedReportBasisSha256,
          publicationBasisSha256:
            mismatchedBasis === 'publication'
              ? '9'.repeat(64)
              : value.expectedPublicationBasisSha256,
        };
      };
      await expect(substituted.publisher.publish(input())).rejects.toMatchObject({
        code: 'integrity_mismatch',
      });
      expect(substituted.calls.map((call) => call.method)).toEqual(['evidence']);
    }
  });

  it('preserves an existing executable regular-file mode', async () => {
    const test = harness();
    test.git.getPath = async (value) => {
      test.calls.push({ method: 'path', input: value });
      return { kind: 'file', blobSha: sha('d'), mode: '100755' };
    };
    await expect(test.publisher.publish(input())).resolves.toMatchObject({
      status: 'published',
    });
    const tree = test.calls.find((call) => call.method === 'tree')?.input as {
      entries: readonly { mode: string }[];
    };
    expect(tree.entries).toEqual([
      expect.objectContaining({ path: 'src/reset.ts', mode: '100755' }),
    ]);
  });

  it('creates deterministic Git objects, a non-force ref, and a verified PR', async () => {
    const test = harness();
    const result = await test.publisher.publish(
      input({
        approvedPaths: ['tests/reset.test.ts', 'src/reset.ts'],
        operations: [
          {
            kind: 'upsert',
            path: 'tests/reset.test.ts',
            content: 'test();\n',
            expectedBaseBlobSha: null,
          },
          {
            kind: 'upsert',
            path: 'src/reset.ts',
            content: 'fixed();\n',
            expectedBaseBlobSha: sha('d'),
          },
        ],
      }),
    );

    expect(result).toEqual({
      status: 'published',
      repository: 'jayesh/sample-auth-app',
      branch: 'specproof/password-reset/run-1',
      baseSha: sha('a'),
      commitSha: sha('b'),
      pullRequestNumber: 42,
      pullRequestUrl: 'https://github.com/jayesh/sample-auth-app/pull/42',
      reused: false,
    });
    expect(test.calls.map((call) => call.method)).toEqual([
      'evidence',
      'permission',
      'base',
      'branch',
      'path',
      'path',
      'permission',
      'base',
      'blob',
      'blob',
      'tree',
      'commit',
      'ref',
      'find-pr',
      'open-pr',
    ]);
    const blobs = test.calls.filter((call) => call.method === 'blob');
    expect(blobs.map((call) => (call.input as { path: string }).path)).toEqual([
      'src/reset.ts',
      'tests/reset.test.ts',
    ]);
    const ref = test.calls.find((call) => call.method === 'ref')?.input as { force: boolean };
    expect(ref.force).toBe(false);
    const pr = test.calls.find((call) => call.method === 'open-pr')?.input as { body: string };
    expect(pr.body).toContain('Verified by SpecProof');
    expect(pr.body).toContain('100% (1/1)');
    expect(pr.body).toContain('Regressions: passed');
    expect(pr.body).toContain('https://specproof.example/reports/report-1');
    expect(pr.body).toContain('a'.repeat(64));
    expect(pr.body).toContain('pnpm vitest run tests/reset.test.ts');
  });

  it('reuses a matching branch and PR, but returns conflict for different content', async () => {
    const reused = harness();
    reused.git.getBranch = async (value) => {
      reused.calls.push({ method: 'branch', input: value });
      return { commitSha: sha('b'), treeSha: sha('c'), parentSha: sha('a') };
    };
    reused.git.findPullRequest = async (value) => {
      reused.calls.push({ method: 'find-pr', input: value });
      return {
        number: 42,
        url: 'https://github.com/jayesh/sample-auth-app/pull/42',
        headBranch: value.headBranch,
        baseBranch: value.baseBranch,
        headCommitSha: sha('b'),
        title: 'SpecProof verified repair: password-reset',
        body: expectedBody(),
      };
    };
    await expect(reused.publisher.publish(input())).resolves.toMatchObject({
      status: 'published',
      reused: true,
      pullRequestNumber: 42,
    });
    expect(
      reused.calls.some((call) =>
        ['blob', 'tree', 'commit', 'ref', 'open-pr'].includes(call.method),
      ),
    ).toBe(false);

    const conflict = harness();
    conflict.git.getBranch = async (value) => {
      conflict.calls.push({ method: 'branch', input: value });
      return { commitSha: sha('9'), treeSha: sha('8'), parentSha: sha('a') };
    };
    await expect(conflict.publisher.publish(input())).resolves.toEqual({
      status: 'conflict',
      repository: 'jayesh/sample-auth-app',
      branch: 'specproof/password-reset/run-1',
      reason: 'branch_content_mismatch',
    });
    expect(
      conflict.calls.some((call) =>
        ['blob', 'tree', 'commit', 'ref', 'open-pr'].includes(call.method),
      ),
    ).toBe(false);
  });

  it('rejects a reused PR whose head moved after branch validation', async () => {
    const test = harness();
    test.git.getBranch = async (value) => {
      test.calls.push({ method: 'branch', input: value });
      return { commitSha: sha('b'), treeSha: sha('c'), parentSha: sha('a') };
    };
    test.git.findPullRequest = async (value) => {
      test.calls.push({ method: 'find-pr', input: value });
      return {
        number: 42,
        url: 'https://github.com/jayesh/sample-auth-app/pull/42',
        headBranch: value.headBranch,
        baseBranch: value.baseBranch,
        headCommitSha: sha('9'),
        title: 'SpecProof verified repair: password-reset',
        body: expectedBody(),
      };
    };
    await expect(test.publisher.publish(input())).resolves.toMatchObject({
      status: 'conflict',
      reason: 'pull_request_mismatch',
    });
  });

  it('recovers a duplicate-PR race by refinding and reusing the matching PR', async () => {
    const test = harness();
    let finds = 0;
    test.git.findPullRequest = async (value) => {
      test.calls.push({ method: 'find-pr', input: value });
      finds += 1;
      return finds === 1
        ? null
        : {
            number: 42,
            url: 'https://github.com/jayesh/sample-auth-app/pull/42',
            headBranch: value.headBranch,
            baseBranch: value.baseBranch,
            headCommitSha: sha('b'),
            title: 'SpecProof verified repair: password-reset',
            body: expectedBody(),
          };
    };
    test.git.openPullRequest = async (value) => {
      test.calls.push({ method: 'open-pr', input: value });
      return { status: 'already_exists' };
    };
    await expect(test.publisher.publish(input())).resolves.toMatchObject({
      status: 'published',
      reused: true,
      pullRequestNumber: 42,
    });
    expect(finds).toBe(2);
  });

  it('builds the verified designation only from a schema-approved report', async () => {
    const tampered = input();
    const partialReport = {
      ...tampered.request.report,
      kind: 'partial' as const,
      regressionsPassed: false,
    };
    const test = harness();
    await expect(
      test.publisher.publish({
        ...tampered,
        request: { ...tampered.request, report: partialReport } as PublicationRequest,
      }),
    ).rejects.toMatchObject({ code: 'guard_rejected' });
    expect(test.calls).toEqual([]);
  });
});
