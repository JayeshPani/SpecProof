import { createHash } from 'node:crypto';

import {
  SourceDescriptorSchema,
  type ArtifactReference,
  type SourceDescriptor,
} from '@specproof/contracts';

const FULL_COMMIT_SHA = /^[0-9a-f]{40}$/;

export const DEFAULT_GITHUB_ARCHIVE_LIMIT_BYTES = 500 * 1024 * 1024;

export interface InstallationRepository {
  readonly id: string;
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly private: boolean;
}

export interface InstallationBranch {
  readonly name: string;
  readonly headSha: string;
}

export interface InstallationTokenProvider {
  getInstallationToken(installationId: string): Promise<string>;
}

export interface GitHubArchive {
  readonly body: AsyncIterable<Uint8Array>;
  readonly mediaType: string;
}

export interface GitHubSourceApi {
  listRepositories(installationToken: string): Promise<readonly InstallationRepository[]>;
  listBranches(
    installationToken: string,
    repository: string,
  ): Promise<readonly InstallationBranch[]>;
  getArchive(
    installationToken: string,
    repository: string,
    commitSha: string,
  ): Promise<GitHubArchive>;
}

export interface ImmutableSourceCommit {
  readonly key: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly mediaType: 'application/zip';
  readonly metadata: Readonly<{
    repository: string;
    branch: string;
    commitSha: string;
  }>;
}

export interface StagedSourceUpload {
  write(chunk: Uint8Array): Promise<void>;
  commit(input: ImmutableSourceCommit): Promise<{
    readonly bucket: string;
    readonly artifactId: string;
  }>;
  abort(): Promise<void>;
}

export interface SourceObjectStore {
  beginImmutableUpload(input: {
    readonly mediaType: 'application/zip';
  }): Promise<StagedSourceUpload>;
}

export type GitHubSourceProviderErrorCode =
  | 'authorization_failed'
  | 'repository_not_available'
  | 'branch_not_available'
  | 'invalid_provider_response'
  | 'archive_too_large'
  | 'provider_unavailable'
  | 'storage_unavailable';

const safeMessages: Record<GitHubSourceProviderErrorCode, string> = {
  authorization_failed: 'Unable to authorize GitHub installation',
  repository_not_available: 'Repository is not available to this installation',
  branch_not_available: 'Branch is not available to this installation',
  invalid_provider_response: 'GitHub returned an invalid source response',
  archive_too_large: 'The repository archive exceeds the supported size limit',
  provider_unavailable: 'GitHub source import is temporarily unavailable',
  storage_unavailable: 'Immutable source storage is temporarily unavailable',
};

export class GitHubSourceProviderError extends Error {
  readonly code: GitHubSourceProviderErrorCode;

  constructor(
    code: GitHubSourceProviderErrorCode,
    operation?: 'list_repositories' | 'list_branches',
  ) {
    super(
      operation === 'list_repositories'
        ? 'Unable to list GitHub repositories'
        : operation === 'list_branches'
          ? 'Unable to list GitHub branches'
          : safeMessages[code],
    );
    this.name = 'GitHubSourceProviderError';
    this.code = code;
  }
}

export interface GitHubSourceProviderDependencies {
  readonly tokenProvider: InstallationTokenProvider;
  readonly api: GitHubSourceApi;
  readonly objectStore: SourceObjectStore;
  readonly maxArchiveBytes?: number;
}

export interface GitHubImportRequest {
  readonly installationId: string;
  readonly repository: string;
  readonly branch: string;
}

export interface GitHubImportResult {
  readonly descriptor: Extract<SourceDescriptor, { readonly kind: 'github' }>;
  readonly artifact: ArtifactReference;
}

function validateInstallationId(value: string): void {
  if (typeof value !== 'string' || !value || value.includes('\0')) {
    throw new GitHubSourceProviderError('authorization_failed');
  }
}

function validateRepositoryName(value: string): void {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)) {
    throw new GitHubSourceProviderError('repository_not_available');
  }
}

function validateBranchName(value: string): void {
  if (typeof value !== 'string' || !value || value.length > 255 || value.includes('\0')) {
    throw new GitHubSourceProviderError('branch_not_available');
  }
}

function validateRepositories(value: readonly InstallationRepository[]): InstallationRepository[] {
  if (!Array.isArray(value)) throw new GitHubSourceProviderError('invalid_provider_response');
  const seen = new Set<string>();
  return value.map((repository) => {
    const folded = repository?.fullName?.toLocaleLowerCase('en-US');
    if (
      !repository ||
      typeof repository.id !== 'string' ||
      !repository.id ||
      typeof repository.fullName !== 'string' ||
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository.fullName) ||
      typeof repository.defaultBranch !== 'string' ||
      !repository.defaultBranch ||
      repository.defaultBranch.length > 255 ||
      typeof repository.private !== 'boolean' ||
      !folded ||
      seen.has(folded)
    ) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    seen.add(folded);
    return {
      id: repository.id,
      fullName: repository.fullName,
      defaultBranch: repository.defaultBranch,
      private: repository.private,
    };
  });
}

function validateBranches(value: readonly InstallationBranch[]): InstallationBranch[] {
  if (!Array.isArray(value)) throw new GitHubSourceProviderError('invalid_provider_response');
  const seen = new Set<string>();
  return value.map((branch) => {
    if (
      !branch ||
      typeof branch.name !== 'string' ||
      !branch.name ||
      branch.name.length > 255 ||
      typeof branch.headSha !== 'string' ||
      !FULL_COMMIT_SHA.test(branch.headSha) ||
      seen.has(branch.name)
    ) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    seen.add(branch.name);
    return { name: branch.name, headSha: branch.headSha };
  });
}

async function safeAbort(upload: StagedSourceUpload): Promise<void> {
  try {
    await upload.abort();
  } catch {
    // Cleanup errors never replace the primary safe failure.
  }
}

async function safeCloseIterator(iterator: AsyncIterator<Uint8Array>): Promise<void> {
  try {
    await iterator.return?.();
  } catch {
    // Iterator cleanup errors never replace the primary safe failure.
  }
}

async function cleanupEarlyExit(
  iterator: AsyncIterator<Uint8Array>,
  upload: StagedSourceUpload,
): Promise<void> {
  await safeCloseIterator(iterator);
  await safeAbort(upload);
}

export class LiveGitHubSourceProvider {
  readonly #tokenProvider: InstallationTokenProvider;
  readonly #api: GitHubSourceApi;
  readonly #objectStore: SourceObjectStore;
  readonly #maxArchiveBytes: number;

  constructor(dependencies: GitHubSourceProviderDependencies) {
    this.#tokenProvider = dependencies.tokenProvider;
    this.#api = dependencies.api;
    this.#objectStore = dependencies.objectStore;
    this.#maxArchiveBytes = dependencies.maxArchiveBytes ?? DEFAULT_GITHUB_ARCHIVE_LIMIT_BYTES;
    if (!Number.isSafeInteger(this.#maxArchiveBytes) || this.#maxArchiveBytes <= 0) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
  }

  async #token(installationId: string): Promise<string> {
    validateInstallationId(installationId);
    try {
      const token = await this.#tokenProvider.getInstallationToken(installationId);
      if (typeof token !== 'string' || !token) throw new Error('empty token');
      return token;
    } catch {
      throw new GitHubSourceProviderError('authorization_failed');
    }
  }

  async #repositories(token: string): Promise<InstallationRepository[]> {
    let response: readonly InstallationRepository[];
    try {
      response = await this.#api.listRepositories(token);
    } catch {
      throw new GitHubSourceProviderError('provider_unavailable', 'list_repositories');
    }
    try {
      return validateRepositories(response);
    } catch {
      throw new GitHubSourceProviderError('invalid_provider_response', 'list_repositories');
    }
  }

  async #branches(token: string, repository: string): Promise<InstallationBranch[]> {
    let response: readonly InstallationBranch[];
    try {
      response = await this.#api.listBranches(token, repository);
    } catch {
      throw new GitHubSourceProviderError('provider_unavailable', 'list_branches');
    }
    try {
      return validateBranches(response);
    } catch {
      throw new GitHubSourceProviderError('invalid_provider_response', 'list_branches');
    }
  }

  async listRepositories(installationId: string): Promise<InstallationRepository[]> {
    return this.#repositories(await this.#token(installationId));
  }

  async listBranches(installationId: string, repository: string): Promise<InstallationBranch[]> {
    validateRepositoryName(repository);
    const token = await this.#token(installationId);
    const repositories = await this.#repositories(token);
    if (!repositories.some((candidate) => candidate.fullName === repository)) {
      throw new GitHubSourceProviderError('repository_not_available');
    }
    return this.#branches(token, repository);
  }

  async importSource(request: GitHubImportRequest): Promise<GitHubImportResult> {
    validateRepositoryName(request.repository);
    validateBranchName(request.branch);
    const token = await this.#token(request.installationId);
    const repositories = await this.#repositories(token);
    if (!repositories.some((candidate) => candidate.fullName === request.repository)) {
      throw new GitHubSourceProviderError('repository_not_available');
    }
    const branches = await this.#branches(token, request.repository);
    const resolved = branches.find((candidate) => candidate.name === request.branch);
    if (!resolved) throw new GitHubSourceProviderError('branch_not_available');

    let archive: GitHubArchive;
    try {
      archive = await this.#api.getArchive(token, request.repository, resolved.headSha);
      if (
        archive.mediaType !== 'application/zip' ||
        !archive.body ||
        typeof archive.body[Symbol.asyncIterator] !== 'function'
      ) {
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
    } catch (error) {
      if (error instanceof GitHubSourceProviderError) throw error;
      throw new GitHubSourceProviderError('provider_unavailable');
    }

    let iterator: AsyncIterator<Uint8Array>;
    try {
      iterator = archive.body[Symbol.asyncIterator]();
      if (!iterator || typeof iterator.next !== 'function') {
        throw new Error('invalid iterator');
      }
    } catch {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }

    let upload: StagedSourceUpload;
    try {
      upload = await this.#objectStore.beginImmutableUpload({ mediaType: 'application/zip' });
      if (
        !upload ||
        typeof upload.write !== 'function' ||
        typeof upload.commit !== 'function' ||
        typeof upload.abort !== 'function'
      ) {
        throw new Error('invalid upload');
      }
    } catch {
      await safeCloseIterator(iterator);
      throw new GitHubSourceProviderError('storage_unavailable');
    }

    const hash = createHash('sha256');
    let sizeBytes = 0;
    while (true) {
      let item: unknown;
      try {
        item = await iterator.next();
      } catch {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('provider_unavailable');
      }
      let done: boolean | undefined;
      let chunk: unknown;
      try {
        if (!item || typeof item !== 'object') throw new Error('invalid iterator result');
        const result = item as { readonly done?: unknown; readonly value?: unknown };
        done = result.done as boolean | undefined;
        if (done !== undefined && typeof done !== 'boolean') {
          throw new Error('invalid iterator done value');
        }
        if (!done) chunk = result.value;
      } catch {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
      if (done) break;
      if (!(chunk instanceof Uint8Array)) {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
      if (chunk.byteLength > this.#maxArchiveBytes - sizeBytes) {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('archive_too_large');
      }
      sizeBytes += chunk.byteLength;
      hash.update(chunk);
      try {
        await upload.write(chunk);
      } catch {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('storage_unavailable');
      }
    }

    const sha256 = hash.digest('hex');
    const key = `sources/sha256/${sha256}.zip`;
    let stored: { readonly bucket: string; readonly artifactId: string };
    try {
      stored = await upload.commit({
        key,
        sha256,
        sizeBytes,
        mediaType: 'application/zip',
        metadata: {
          repository: request.repository,
          branch: request.branch,
          commitSha: resolved.headSha,
        },
      });
    } catch {
      await safeAbort(upload);
      throw new GitHubSourceProviderError('storage_unavailable');
    }

    let bucket: string;
    let artifactId: string;
    try {
      if (!stored || typeof stored !== 'object') throw new Error('invalid store result');
      bucket = stored.bucket;
      artifactId = stored.artifactId;
      if (typeof bucket !== 'string' || !bucket || typeof artifactId !== 'string' || !artifactId) {
        throw new Error('invalid store result');
      }
    } catch {
      await safeAbort(upload);
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    const artifact: ArtifactReference = {
      artifactId,
      kind: 'source',
      bucket,
      key,
      sha256,
      sizeBytes,
      mediaType: 'application/zip',
    };
    const parsed = SourceDescriptorSchema.safeParse({
      kind: 'github',
      repository: request.repository,
      branch: request.branch,
      commitSha: resolved.headSha,
      bundle: artifact,
    });
    if (!parsed.success || parsed.data.kind !== 'github') {
      await safeAbort(upload);
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    return { descriptor: parsed.data, artifact };
  }
}

export function createGitHubSourceProvider(
  dependencies: GitHubSourceProviderDependencies,
): LiveGitHubSourceProvider {
  return new LiveGitHubSourceProvider(dependencies);
}
