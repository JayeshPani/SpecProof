import { createHash } from 'node:crypto';

import {
  PublicationRequestSchema,
  type ArtifactReference,
  type PublicationRequest,
} from '@specproof/contracts';

import { assessPublication, type PublicationGuardInput } from './guard.js';

const GIT_SHA = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const BRANCH_SEGMENT = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_OPERATIONS = 1_000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export type GitHubPublisherErrorCode =
  | 'guard_rejected'
  | 'invalid_input'
  | 'permission_unavailable'
  | 'permission_denied'
  | 'evidence_unavailable'
  | 'github_unavailable'
  | 'base_blob_mismatch'
  | 'integrity_mismatch';

const safeMessages: Record<GitHubPublisherErrorCode, string> = {
  guard_rejected: 'Publication was rejected by the verified-report guard',
  invalid_input: 'Publication input is invalid or unsafe',
  permission_unavailable: 'GitHub installation permissions could not be verified',
  permission_denied: 'The GitHub App installation lacks the required repository permissions',
  evidence_unavailable: 'The signed report evidence could not be verified',
  github_unavailable: 'GitHub publication is temporarily unavailable',
  base_blob_mismatch: 'A patched file no longer matches its verified base blob',
  integrity_mismatch: 'GitHub returned objects that do not match the verified publication',
};

export class GitHubPublisherError extends Error {
  readonly code: GitHubPublisherErrorCode;

  constructor(code: GitHubPublisherErrorCode) {
    super(safeMessages[code]);
    this.name = 'GitHubPublisherError';
    this.code = code;
  }
}

export interface InstallationPermissionPort {
  check(input: { readonly installationId: string; readonly repository: string }): Promise<{
    readonly repository: string;
    readonly canReadContents: boolean;
    readonly canWriteContents: boolean;
    readonly canWritePullRequests: boolean;
  }>;
}

export interface GitBaseRef {
  readonly repository: string;
  readonly branch: string;
  readonly commitSha: string;
  readonly treeSha: string;
}

export interface GitBranchState {
  readonly commitSha: string;
  readonly treeSha: string;
  readonly parentSha: string;
}

export type GitPathState =
  | { readonly kind: 'missing' }
  | {
      readonly kind: 'file';
      readonly blobSha: string;
      readonly mode: '100644' | '100755';
    }
  | { readonly kind: 'symlink' | 'directory' | 'submodule' };

export interface PullRequestState {
  readonly number: number;
  readonly url: string;
  readonly headBranch: string;
  readonly baseBranch: string;
  readonly headCommitSha: string;
  readonly title: string;
  readonly body: string;
}

export interface VerifiedPublicationEvidence {
  readonly signatureVerified: true;
  readonly signedJsonSha256: string;
  readonly reportId: string;
  readonly reportUrl: string;
  readonly reportBasisSha256: string;
  readonly publicationBasisSha256: string;
  readonly commands: readonly string[];
}

export interface PublicationEvidencePort {
  verify(input: {
    readonly signedJson: ArtifactReference;
    readonly expectedSha256: string;
    readonly expectedReportBasisSha256: string;
    readonly expectedPublicationBasisSha256: string;
  }): Promise<VerifiedPublicationEvidence>;
}

export interface GitDataPort {
  getBaseRef(input: { readonly repository: string; readonly branch: string }): Promise<GitBaseRef>;
  getBranch(input: {
    readonly repository: string;
    readonly branch: string;
  }): Promise<GitBranchState | null>;
  getPath(input: {
    readonly repository: string;
    readonly treeSha: string;
    readonly path: string;
  }): Promise<GitPathState>;
  createBlob(input: {
    readonly repository: string;
    readonly path: string;
    readonly content: string;
    readonly encoding: 'utf-8';
  }): Promise<{ readonly blobSha: string }>;
  createTree(input: {
    readonly repository: string;
    readonly baseTreeSha: string;
    readonly entries: readonly {
      readonly path: string;
      readonly mode: '100644' | '100755';
      readonly type: 'blob';
      readonly sha: string | null;
    }[];
  }): Promise<{ readonly treeSha: string }>;
  createCommit(input: {
    readonly repository: string;
    readonly message: string;
    readonly treeSha: string;
    readonly parentSha: string;
    readonly author: {
      readonly name: 'SpecProof';
      readonly email: 'specproof[bot]@users.noreply.github.com';
      readonly date: string;
    };
    readonly committer: {
      readonly name: 'SpecProof';
      readonly email: 'specproof[bot]@users.noreply.github.com';
      readonly date: string;
    };
  }): Promise<{ readonly commitSha: string }>;
  createRef(input: {
    readonly repository: string;
    readonly ref: string;
    readonly commitSha: string;
    readonly force: false;
  }): Promise<
    { readonly status: 'created' } | { readonly status: 'exists'; readonly branch: GitBranchState }
  >;
  findPullRequest(input: {
    readonly repository: string;
    readonly headBranch: string;
    readonly baseBranch: string;
  }): Promise<PullRequestState | null>;
  openPullRequest(input: {
    readonly repository: string;
    readonly headBranch: string;
    readonly baseBranch: string;
    readonly title: string;
    readonly body: string;
  }): Promise<
    | { readonly status: 'opened'; readonly pullRequest: PullRequestState }
    | { readonly status: 'already_exists' }
  >;
}

export type GitFileOperation =
  | {
      readonly kind: 'upsert';
      readonly path: string;
      readonly content: string;
      readonly expectedBaseBlobSha: string | null;
    }
  | {
      readonly kind: 'delete';
      readonly path: string;
      readonly expectedBaseBlobSha: string;
    };

export interface GitHubPublicationInput extends PublicationGuardInput {
  readonly installationId: string;
  readonly projectSlug: string;
  readonly runId: string;
  readonly expectedTreeSha: string;
  readonly verifiedBaseTreeSha: string;
  readonly approvedPaths: readonly string[];
  readonly operations: readonly GitFileOperation[];
  readonly reportUrl: string;
  readonly signedEvidenceDigest: string;
  readonly commands: readonly string[];
  readonly force?: boolean;
}

export type GitHubPublicationResult =
  | {
      readonly status: 'drifted';
      readonly repository: string;
      readonly branch: string;
      readonly expectedBaseSha: string;
      readonly actualBaseSha: string;
    }
  | {
      readonly status: 'conflict';
      readonly repository: string;
      readonly branch: string;
      readonly reason: 'branch_content_mismatch' | 'pull_request_mismatch';
    }
  | {
      readonly status: 'published';
      readonly repository: string;
      readonly branch: string;
      readonly baseSha: string;
      readonly commitSha: string;
      readonly pullRequestNumber: number;
      readonly pullRequestUrl: string;
      readonly reused: boolean;
    };

export interface GitHubPublisherDependencies {
  readonly permissions: InstallationPermissionPort;
  readonly evidence: PublicationEvidencePort;
  readonly git: GitDataPort;
}

interface ValidatedPublication {
  readonly input: {
    readonly installationId: string;
    readonly projectSlug: string;
    readonly runId: string;
    readonly expectedTreeSha: string;
    readonly verifiedBaseTreeSha: string;
  };
  readonly request: PublicationRequest;
  readonly repository: string;
  readonly branch: string;
  readonly operations: readonly GitFileOperation[];
  readonly approvedPaths: readonly string[];
  readonly reportBasisSha256: string;
  readonly publicationBasisSha256: string;
  readonly requestedNarrative: {
    readonly reportUrl: string;
    readonly digest: string;
    readonly commands: readonly string[];
  };
  readonly body: string;
}

function invalidInput(): never {
  throw new GitHubPublisherError('invalid_input');
}

function isUtf8Text(value: string): boolean {
  if (value.includes('\0')) return false;
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false;
    }
  }
  return true;
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right, 'en-US'))
        .map(([key, nested]) => [key, stableValue(nested)]),
    );
  }
  return value;
}

function sha256Json(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(stableValue(value)))
    .digest('hex');
}

function reportBasisSha256(request: PublicationRequest): string {
  const { signedJson: _signedJson, ...reportWithoutSignedJson } = request.report;
  return sha256Json(reportWithoutSignedJson);
}

function publicationBasisSha256(input: {
  readonly request: PublicationRequest;
  readonly projectSlug: string;
  readonly runId: string;
  readonly branch: string;
  readonly verifiedBaseTreeSha: string;
  readonly expectedTreeSha: string;
  readonly approvedPaths: readonly string[];
  readonly operations: readonly GitFileOperation[];
  readonly reportBasisSha256: string;
}): string {
  return sha256Json({
    projectId: input.request.publication.projectId,
    reportId: input.request.report.id,
    reportBasisSha256: input.reportBasisSha256,
    repository: input.request.publication.repository,
    baseBranch: input.request.publication.baseBranch,
    checkedBaseSha: input.request.publication.checkedBaseSha,
    currentBaseSha: input.request.publication.currentBaseSha,
    verifiedBaseTreeSha: input.verifiedBaseTreeSha,
    patchSha256: input.request.patch.sha256,
    projectSlug: input.projectSlug,
    runId: input.runId,
    branch: input.branch,
    expectedTreeSha: input.expectedTreeSha,
    verifiedCommitSha: input.request.publication.verifiedCommitSha,
    approvedPaths: [...input.approvedPaths].sort((left, right) =>
      left.localeCompare(right, 'en-US'),
    ),
    operations: input.operations.map((operation) =>
      operation.kind === 'upsert'
        ? {
            kind: operation.kind,
            path: operation.path,
            contentSha256: createHash('sha256').update(operation.content).digest('hex'),
            expectedBaseBlobSha: operation.expectedBaseBlobSha,
          }
        : operation,
    ),
  });
}

function canonicalPath(value: string): { readonly path: string; readonly key: string } {
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value.length > 1_024 ||
    value.includes('\0')
  ) {
    return invalidInput();
  }
  let normalized: string;
  try {
    normalized = value.normalize('NFKC');
  } catch {
    return invalidInput();
  }
  if (
    normalized.includes('\\') ||
    normalized.startsWith('/') ||
    normalized.startsWith('//') ||
    /^[A-Za-z]:/.test(normalized)
  ) {
    return invalidInput();
  }
  const segments = normalized.split('/');
  if (
    segments.some(
      (segment) => !segment || segment === '.' || segment === '..' || segment.length > 255,
    )
  ) {
    return invalidInput();
  }
  const path = segments.join('/');
  let key: string;
  try {
    key = path.toLocaleUpperCase('en-US').toLocaleLowerCase('en-US');
  } catch {
    return invalidInput();
  }
  return { path, key };
}

function validatedReportUrl(value: string): string {
  try {
    if (typeof value !== 'string' || value.length > 2_048 || value !== value.trim()) {
      return invalidInput();
    }
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return invalidInput();
    return url.toString();
  } catch (error) {
    if (error instanceof GitHubPublisherError) throw error;
    return invalidInput();
  }
}

function htmlEscape(value: string): string {
  return value.replace(/[&<>]/g, (character) => {
    const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
    return entities[character] ?? character;
  });
}

function guardedRequest(input: GitHubPublicationInput): PublicationRequest {
  try {
    assessPublication(input);
    return PublicationRequestSchema.parse(input.request);
  } catch {
    throw new GitHubPublisherError('guard_rejected');
  }
}

function validatedNarrative(
  input: GitHubPublicationInput,
  request: PublicationRequest,
): {
  readonly reportUrl: string;
  readonly digest: string;
  readonly commands: readonly string[];
} {
  const reportUrl = validatedReportUrl(input.reportUrl);
  if (
    typeof input.signedEvidenceDigest !== 'string' ||
    !SHA256.test(input.signedEvidenceDigest) ||
    !Array.isArray(input.commands) ||
    input.commands.length === 0 ||
    input.commands.length > 100 ||
    input.commands.some(
      (command) =>
        typeof command !== 'string' ||
        !command ||
        command !== command.trim() ||
        command.length > 4_096 ||
        !isUtf8Text(command),
    )
  ) {
    return invalidInput();
  }
  if (input.signedEvidenceDigest !== request.report.signedJson.sha256) {
    throw new GitHubPublisherError('integrity_mismatch');
  }
  if (
    request.report.kind !== 'verified' ||
    request.report.approvalStatus !== 'approved' ||
    !request.report.coverage.isFullyCovered ||
    request.report.coverage.percentage !== 100 ||
    !request.report.regressionsPassed
  ) {
    throw new GitHubPublisherError('guard_rejected');
  }
  return { reportUrl, digest: input.signedEvidenceDigest, commands: [...input.commands] };
}

function verifiedNarrative(
  requested: ReturnType<typeof validatedNarrative>,
  evidence: VerifiedPublicationEvidence,
  request: PublicationRequest,
): ReturnType<typeof validatedNarrative> {
  try {
    if (
      evidence.signatureVerified !== true ||
      evidence.signedJsonSha256 !== requested.digest ||
      evidence.reportId !== request.report.id ||
      evidence.reportUrl !== requested.reportUrl ||
      !Array.isArray(evidence.commands) ||
      evidence.commands.length !== requested.commands.length ||
      !evidence.commands.every(
        (command, index) => typeof command === 'string' && command === requested.commands[index],
      )
    ) {
      throw new Error('evidence mismatch');
    }
    return {
      reportUrl: requested.reportUrl,
      digest: evidence.signedJsonSha256,
      commands: [...evidence.commands],
    };
  } catch {
    throw new GitHubPublisherError('integrity_mismatch');
  }
}

function bodyFromValidated(
  request: PublicationRequest,
  narrative: ReturnType<typeof validatedNarrative>,
): string {
  const coverage = request.report.coverage;
  const commands = narrative.commands
    .map((command) => `<li><code>${htmlEscape(command)}</code></li>`)
    .join('');
  return [
    '## Verified by SpecProof',
    '',
    `Coverage: ${coverage.percentage}% (${coverage.verified}/${coverage.totalInScope})`,
    'Regressions: passed',
    `Report: ${narrative.reportUrl}`,
    `Signed evidence SHA-256: ${narrative.digest}`,
    '',
    'Exact verification commands:',
    `<ol>${commands}</ol>`,
  ].join('\n');
}

function validateLocalInput(input: GitHubPublicationInput): ValidatedPublication {
  const request = guardedRequest(input);
  let installationId: string;
  let projectSlug: string;
  let runId: string;
  let expectedTreeSha: string;
  let verifiedBaseTreeSha: string;
  let force: unknown;
  try {
    installationId = input.installationId;
    projectSlug = input.projectSlug;
    runId = input.runId;
    expectedTreeSha = input.expectedTreeSha;
    verifiedBaseTreeSha = input.verifiedBaseTreeSha;
    force = input.force;
  } catch {
    return invalidInput();
  }
  if (
    typeof installationId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(installationId) ||
    typeof projectSlug !== 'string' ||
    !BRANCH_SEGMENT.test(projectSlug) ||
    typeof runId !== 'string' ||
    !BRANCH_SEGMENT.test(runId) ||
    !GIT_SHA.test(expectedTreeSha) ||
    !GIT_SHA.test(verifiedBaseTreeSha) ||
    force === true
  ) {
    return invalidInput();
  }
  const branch = `specproof/${projectSlug}/${runId}`;
  if (
    request.publication.proposedBranch !== branch ||
    branch === request.publication.baseBranch ||
    !Array.isArray(input.approvedPaths) ||
    input.approvedPaths.length === 0 ||
    input.approvedPaths.length > MAX_OPERATIONS ||
    !Array.isArray(input.operations) ||
    input.operations.length === 0 ||
    input.operations.length > MAX_OPERATIONS
  ) {
    return invalidInput();
  }
  const approved = new Map<string, string>();
  for (const value of input.approvedPaths) {
    const path = canonicalPath(value);
    if (approved.has(path.key)) return invalidInput();
    approved.set(path.key, path.path);
  }
  const operations: GitFileOperation[] = [];
  const operationPaths = new Set<string>();
  for (const operation of input.operations) {
    let kind: unknown;
    let rawPath: unknown;
    let expectedBaseBlobSha: unknown;
    try {
      kind = operation.kind;
      rawPath = operation.path;
      expectedBaseBlobSha = operation.expectedBaseBlobSha;
    } catch {
      return invalidInput();
    }
    if (typeof rawPath !== 'string') return invalidInput();
    const path = canonicalPath(rawPath);
    if (approved.get(path.key) !== path.path || operationPaths.has(path.key)) {
      return invalidInput();
    }
    operationPaths.add(path.key);
    if (
      expectedBaseBlobSha !== null &&
      (typeof expectedBaseBlobSha !== 'string' || !GIT_SHA.test(expectedBaseBlobSha))
    ) {
      return invalidInput();
    }
    if (kind === 'upsert') {
      let content: unknown;
      try {
        content = operation.content;
      } catch {
        return invalidInput();
      }
      if (
        typeof content !== 'string' ||
        !isUtf8Text(content) ||
        new TextEncoder().encode(content).byteLength > MAX_FILE_BYTES
      ) {
        return invalidInput();
      }
      operations.push({
        kind,
        path: path.path,
        content,
        expectedBaseBlobSha: expectedBaseBlobSha as string | null,
      });
    } else if (kind === 'delete' && typeof expectedBaseBlobSha === 'string') {
      operations.push({ kind, path: path.path, expectedBaseBlobSha });
    } else {
      return invalidInput();
    }
  }
  operations.sort((left, right) => left.path.localeCompare(right.path, 'en-US'));
  const approvedPaths = [...approved.values()].sort((left, right) =>
    left.localeCompare(right, 'en-US'),
  );
  const reportBasis = reportBasisSha256(request);
  const publicationBasis = publicationBasisSha256({
    request,
    projectSlug,
    runId,
    branch,
    verifiedBaseTreeSha,
    expectedTreeSha,
    approvedPaths,
    operations,
    reportBasisSha256: reportBasis,
  });
  const narrative = validatedNarrative(input, request);
  return {
    input: {
      installationId,
      projectSlug,
      runId,
      expectedTreeSha,
      verifiedBaseTreeSha,
    },
    request,
    repository: request.publication.repository,
    branch,
    operations,
    approvedPaths,
    reportBasisSha256: reportBasis,
    publicationBasisSha256: publicationBasis,
    requestedNarrative: narrative,
    body: '',
  };
}

function conflict(
  repository: string,
  branch: string,
  reason: 'branch_content_mismatch' | 'pull_request_mismatch' = 'branch_content_mismatch',
): GitHubPublicationResult {
  return { status: 'conflict', repository, branch, reason };
}

function safePullRequest(value: PullRequestState, repository: string): PullRequestState {
  try {
    if (
      !Number.isSafeInteger(value.number) ||
      value.number <= 0 ||
      typeof value.url !== 'string' ||
      typeof value.headBranch !== 'string' ||
      typeof value.baseBranch !== 'string' ||
      !GIT_SHA.test(value.headCommitSha) ||
      typeof value.title !== 'string' ||
      typeof value.body !== 'string'
    ) {
      throw new Error('invalid pull request');
    }
    const url = new URL(value.url);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'github.com' ||
      url.pathname !== `/${repository}/pull/${value.number}` ||
      url.search ||
      url.hash
    ) {
      throw new Error('invalid pull request URL');
    }
    return {
      number: value.number,
      url: url.toString(),
      headBranch: value.headBranch,
      baseBranch: value.baseBranch,
      headCommitSha: value.headCommitSha,
      title: value.title,
      body: value.body,
    };
  } catch {
    throw new GitHubPublisherError('github_unavailable');
  }
}

function titleFor(value: ValidatedPublication): string {
  return `SpecProof verified repair: ${value.input.projectSlug}`;
}

function pullRequestMatches(value: ValidatedPublication, pullRequest: PullRequestState): boolean {
  return (
    pullRequest.headBranch === value.branch &&
    pullRequest.baseBranch === value.request.publication.baseBranch &&
    pullRequest.headCommitSha === value.request.publication.verifiedCommitSha &&
    pullRequest.title === titleFor(value) &&
    pullRequest.body === value.body
  );
}

export class GitHubPublisher {
  readonly #permissions: InstallationPermissionPort;
  readonly #evidence: PublicationEvidencePort;
  readonly #git: GitDataPort;

  constructor(dependencies: GitHubPublisherDependencies) {
    this.#permissions = dependencies.permissions;
    this.#evidence = dependencies.evidence;
    this.#git = dependencies.git;
  }

  async #verifiedEvidence(
    value: ValidatedPublication,
  ): Promise<ReturnType<typeof validatedNarrative>> {
    let evidence: VerifiedPublicationEvidence;
    try {
      evidence = await this.#evidence.verify({
        signedJson: value.request.report.signedJson,
        expectedSha256: value.request.report.signedJson.sha256,
        expectedReportBasisSha256: value.reportBasisSha256,
        expectedPublicationBasisSha256: value.publicationBasisSha256,
      });
    } catch {
      throw new GitHubPublisherError('evidence_unavailable');
    }
    try {
      if (
        evidence.reportBasisSha256 !== value.reportBasisSha256 ||
        evidence.publicationBasisSha256 !== value.publicationBasisSha256
      ) {
        throw new Error('signed basis mismatch');
      }
    } catch {
      throw new GitHubPublisherError('integrity_mismatch');
    }
    return verifiedNarrative(value.requestedNarrative, evidence, value.request);
  }

  async #checkPermissions(value: ValidatedPublication): Promise<void> {
    let permission: Awaited<ReturnType<InstallationPermissionPort['check']>>;
    try {
      const response = await this.#permissions.check({
        installationId: value.input.installationId,
        repository: value.repository,
      });
      if (
        response.repository !== value.repository ||
        typeof response.canReadContents !== 'boolean' ||
        typeof response.canWriteContents !== 'boolean' ||
        typeof response.canWritePullRequests !== 'boolean'
      ) {
        throw new Error('invalid permission response');
      }
      permission = {
        repository: response.repository,
        canReadContents: response.canReadContents,
        canWriteContents: response.canWriteContents,
        canWritePullRequests: response.canWritePullRequests,
      };
    } catch {
      throw new GitHubPublisherError('permission_unavailable');
    }
    if (
      !permission.canReadContents ||
      !permission.canWriteContents ||
      !permission.canWritePullRequests
    ) {
      throw new GitHubPublisherError('permission_denied');
    }
  }

  async #base(value: ValidatedPublication): Promise<GitBaseRef> {
    try {
      const base = await this.#git.getBaseRef({
        repository: value.repository,
        branch: value.request.publication.baseBranch,
      });
      if (
        base.repository !== value.repository ||
        base.branch !== value.request.publication.baseBranch ||
        !GIT_SHA.test(base.commitSha) ||
        !GIT_SHA.test(base.treeSha)
      ) {
        throw new Error('invalid base response');
      }
      return { ...base };
    } catch {
      throw new GitHubPublisherError('github_unavailable');
    }
  }

  async #branch(value: ValidatedPublication): Promise<GitBranchState | null> {
    try {
      const branch = await this.#git.getBranch({
        repository: value.repository,
        branch: value.branch,
      });
      if (branch === null) return null;
      if (
        !GIT_SHA.test(branch.commitSha) ||
        !GIT_SHA.test(branch.treeSha) ||
        !GIT_SHA.test(branch.parentSha)
      ) {
        throw new Error('invalid branch response');
      }
      return { ...branch };
    } catch {
      throw new GitHubPublisherError('github_unavailable');
    }
  }

  #drift(value: ValidatedPublication, actualBaseSha: string): GitHubPublicationResult {
    return {
      status: 'drifted',
      repository: value.repository,
      branch: value.request.publication.baseBranch,
      expectedBaseSha: value.request.publication.currentBaseSha,
      actualBaseSha,
    };
  }

  async #findPullRequest(value: ValidatedPublication): Promise<PullRequestState | null> {
    try {
      const pullRequest = await this.#git.findPullRequest({
        repository: value.repository,
        headBranch: value.branch,
        baseBranch: value.request.publication.baseBranch,
      });
      return pullRequest === null ? null : safePullRequest(pullRequest, value.repository);
    } catch (error) {
      if (error instanceof GitHubPublisherError) throw error;
      throw new GitHubPublisherError('github_unavailable');
    }
  }

  async #openPullRequest(
    value: ValidatedPublication,
  ): Promise<
    | { readonly status: 'opened'; readonly pullRequest: PullRequestState }
    | { readonly status: 'already_exists' }
  > {
    try {
      const result = await this.#git.openPullRequest({
        repository: value.repository,
        headBranch: value.branch,
        baseBranch: value.request.publication.baseBranch,
        title: titleFor(value),
        body: value.body,
      });
      if (result.status === 'already_exists') return { status: 'already_exists' };
      if (result.status !== 'opened') throw new Error('invalid pull request result');
      return {
        status: 'opened',
        pullRequest: safePullRequest(result.pullRequest, value.repository),
      };
    } catch (error) {
      if (error instanceof GitHubPublisherError) throw error;
      throw new GitHubPublisherError('github_unavailable');
    }
  }

  async #openOrReusePullRequest(
    value: ValidatedPublication,
  ): Promise<
    | { readonly status: 'ready'; readonly pullRequest: PullRequestState; readonly reused: boolean }
    | { readonly status: 'conflict' }
  > {
    const existing = await this.#findPullRequest(value);
    if (existing) {
      return pullRequestMatches(value, existing)
        ? { status: 'ready', pullRequest: existing, reused: true }
        : { status: 'conflict' };
    }
    const opened = await this.#openPullRequest(value);
    if (opened.status === 'opened') {
      return pullRequestMatches(value, opened.pullRequest)
        ? { status: 'ready', pullRequest: opened.pullRequest, reused: false }
        : { status: 'conflict' };
    }
    const raced = await this.#findPullRequest(value);
    if (!raced) throw new GitHubPublisherError('github_unavailable');
    return pullRequestMatches(value, raced)
      ? { status: 'ready', pullRequest: raced, reused: true }
      : { status: 'conflict' };
  }

  #success(
    value: ValidatedPublication,
    pullRequest: PullRequestState,
    reused: boolean,
  ): GitHubPublicationResult {
    return {
      status: 'published',
      repository: value.repository,
      branch: value.branch,
      baseSha: value.request.publication.currentBaseSha,
      commitSha: value.request.publication.verifiedCommitSha,
      pullRequestNumber: pullRequest.number,
      pullRequestUrl: pullRequest.url,
      reused,
    };
  }

  async publish(input: GitHubPublicationInput): Promise<GitHubPublicationResult> {
    const local = validateLocalInput(input);
    const narrative = await this.#verifiedEvidence(local);
    const value: ValidatedPublication = {
      ...local,
      body: bodyFromValidated(local.request, narrative),
    };
    await this.#checkPermissions(value);
    const initialBase = await this.#base(value);
    if (initialBase.commitSha !== value.request.publication.currentBaseSha) {
      return this.#drift(value, initialBase.commitSha);
    }
    if (initialBase.treeSha !== value.input.verifiedBaseTreeSha) {
      throw new GitHubPublisherError('integrity_mismatch');
    }
    const existingBranch = await this.#branch(value);
    if (existingBranch) {
      if (
        existingBranch.commitSha !== value.request.publication.verifiedCommitSha ||
        existingBranch.treeSha !== value.input.expectedTreeSha ||
        existingBranch.parentSha !== value.request.publication.currentBaseSha
      ) {
        return conflict(value.repository, value.branch);
      }
      const existingPullRequest = await this.#findPullRequest(value);
      if (existingPullRequest) {
        return pullRequestMatches(value, existingPullRequest)
          ? this.#success(value, existingPullRequest, true)
          : conflict(value.repository, value.branch, 'pull_request_mismatch');
      }
      await this.#checkPermissions(value);
      const currentBase = await this.#base(value);
      if (currentBase.commitSha !== value.request.publication.currentBaseSha) {
        return this.#drift(value, currentBase.commitSha);
      }
      if (currentBase.treeSha !== value.input.verifiedBaseTreeSha) {
        throw new GitHubPublisherError('integrity_mismatch');
      }
      const pullRequest = await this.#openOrReusePullRequest(value);
      return pullRequest.status === 'conflict'
        ? conflict(value.repository, value.branch, 'pull_request_mismatch')
        : this.#success(value, pullRequest.pullRequest, true);
    }

    const pathModes = new Map<string, '100644' | '100755'>();
    for (const operation of value.operations) {
      let path: GitPathState;
      try {
        const response = await this.#git.getPath({
          repository: value.repository,
          treeSha: initialBase.treeSha,
          path: operation.path,
        });
        if (
          response.kind !== 'missing' &&
          response.kind !== 'file' &&
          response.kind !== 'symlink' &&
          response.kind !== 'directory' &&
          response.kind !== 'submodule'
        ) {
          throw new Error('invalid path response');
        }
        if (response.kind === 'file') {
          if (
            !GIT_SHA.test(response.blobSha) ||
            (response.mode !== '100644' && response.mode !== '100755')
          ) {
            throw new Error('invalid blob response');
          }
          path = { kind: 'file', blobSha: response.blobSha, mode: response.mode };
        } else {
          path = { kind: response.kind };
        }
      } catch {
        throw new GitHubPublisherError('github_unavailable');
      }
      if (path.kind !== 'missing' && path.kind !== 'file') {
        throw new GitHubPublisherError('invalid_input');
      }
      if (
        (path.kind === 'missing' && operation.expectedBaseBlobSha !== null) ||
        (path.kind === 'file' && path.blobSha !== operation.expectedBaseBlobSha)
      ) {
        throw new GitHubPublisherError('base_blob_mismatch');
      }
      pathModes.set(operation.path, path.kind === 'file' ? path.mode : '100644');
    }

    await this.#checkPermissions(value);
    const currentBase = await this.#base(value);
    if (currentBase.commitSha !== value.request.publication.currentBaseSha) {
      return this.#drift(value, currentBase.commitSha);
    }
    if (currentBase.treeSha !== value.input.verifiedBaseTreeSha) {
      throw new GitHubPublisherError('integrity_mismatch');
    }

    const entries: Array<{
      readonly path: string;
      readonly mode: '100644' | '100755';
      readonly type: 'blob';
      readonly sha: string | null;
    }> = [];
    for (const operation of value.operations) {
      if (operation.kind === 'delete') {
        entries.push({
          path: operation.path,
          mode: pathModes.get(operation.path) ?? '100644',
          type: 'blob',
          sha: null,
        });
        continue;
      }
      let blobSha: string;
      try {
        const blob = await this.#git.createBlob({
          repository: value.repository,
          path: operation.path,
          content: operation.content,
          encoding: 'utf-8',
        });
        blobSha = blob.blobSha;
      } catch {
        throw new GitHubPublisherError('github_unavailable');
      }
      if (!GIT_SHA.test(blobSha)) throw new GitHubPublisherError('integrity_mismatch');
      entries.push({
        path: operation.path,
        mode: pathModes.get(operation.path) ?? '100644',
        type: 'blob',
        sha: blobSha,
      });
    }

    let treeSha: string;
    try {
      const tree = await this.#git.createTree({
        repository: value.repository,
        baseTreeSha: currentBase.treeSha,
        entries,
      });
      treeSha = tree.treeSha;
    } catch {
      throw new GitHubPublisherError('github_unavailable');
    }
    if (treeSha !== value.input.expectedTreeSha) {
      throw new GitHubPublisherError('integrity_mismatch');
    }

    let commitSha: string;
    try {
      const commit = await this.#git.createCommit({
        repository: value.repository,
        message: `SpecProof verified repair for ${value.input.projectSlug} (${value.input.runId})`,
        treeSha,
        parentSha: currentBase.commitSha,
        author: {
          name: 'SpecProof',
          email: 'specproof[bot]@users.noreply.github.com',
          date: value.request.publication.createdAt,
        },
        committer: {
          name: 'SpecProof',
          email: 'specproof[bot]@users.noreply.github.com',
          date: value.request.publication.createdAt,
        },
      });
      commitSha = commit.commitSha;
    } catch {
      throw new GitHubPublisherError('github_unavailable');
    }
    if (commitSha !== value.request.publication.verifiedCommitSha) {
      throw new GitHubPublisherError('integrity_mismatch');
    }

    let refResult: Awaited<ReturnType<GitDataPort['createRef']>>;
    try {
      const response = await this.#git.createRef({
        repository: value.repository,
        ref: `refs/heads/${value.branch}`,
        commitSha,
        force: false,
      });
      if (response.status === 'created') {
        refResult = { status: 'created' };
      } else if (response.status === 'exists') {
        const branch = response.branch;
        if (
          !GIT_SHA.test(branch.commitSha) ||
          !GIT_SHA.test(branch.treeSha) ||
          !GIT_SHA.test(branch.parentSha)
        ) {
          throw new Error('invalid ref response');
        }
        refResult = {
          status: 'exists',
          branch: {
            commitSha: branch.commitSha,
            treeSha: branch.treeSha,
            parentSha: branch.parentSha,
          },
        };
      } else {
        throw new Error('invalid ref response');
      }
    } catch {
      throw new GitHubPublisherError('github_unavailable');
    }
    if (refResult.status === 'exists') {
      const branch = refResult.branch;
      if (
        branch.commitSha !== commitSha ||
        branch.treeSha !== treeSha ||
        branch.parentSha !== currentBase.commitSha
      ) {
        return conflict(value.repository, value.branch);
      }
    }

    const pullRequest = await this.#openOrReusePullRequest(value);
    if (pullRequest.status === 'conflict') {
      return conflict(value.repository, value.branch, 'pull_request_mismatch');
    }
    return this.#success(
      value,
      pullRequest.pullRequest,
      refResult.status === 'exists' || pullRequest.reused,
    );
  }
}

export function createGitHubPublisher(dependencies: GitHubPublisherDependencies): GitHubPublisher {
  return new GitHubPublisher(dependencies);
}
