import { createHash } from 'node:crypto';

import { SourceDescriptorSchema, type SourceDescriptor } from '@specproof/contracts';

const FULL_COMMIT_SHA = /^[0-9a-f]{40}$/;
const MAX_GITHUB_ARCHIVE_BYTES = 500 * 1024 * 1024;

export interface InstallationRepository {
  readonly id?: string;
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly private?: boolean;
}

export type InstallationBranch =
  | { readonly name: string; readonly commitSha: string; readonly headSha?: never }
  | { readonly name: string; readonly headSha: string; readonly commitSha?: never };

export type GitHubInstallationId = string | number;

export interface InstallationTokenProvider {
  mintInstallationToken(installationId: GitHubInstallationId): Promise<string>;
}

export interface GitHubSourceApi {
  listRepositories(
    installationToken: string,
    installationId: GitHubInstallationId,
  ): Promise<readonly InstallationRepository[]>;
  listBranches(
    installationToken: string,
    repository: string,
  ): Promise<readonly InstallationBranch[]>;
  resolveBranch(
    installationToken: string,
    repository: string,
    branch: string,
  ): Promise<{ readonly commitSha: string }>;
  fetchArchive(
    installationToken: string,
    repository: string,
    commitSha: string,
  ): Promise<AsyncIterable<Uint8Array>>;
}

export interface ImmutableSourceObjectInput {
  readonly key: string;
  readonly chunks: readonly Uint8Array[];
  readonly body: AsyncIterable<Uint8Array>;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly mediaType: 'application/zip';
  readonly metadata: Readonly<Record<string, string>>;
}

export interface SourceObjectStore {
  putImmutable(
    input: ImmutableSourceObjectInput,
  ): Promise<{ readonly bucket: string; readonly artifactId: string }>;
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
  readonly store: SourceObjectStore;
}

export interface InstallationRequest {
  readonly installationId: GitHubInstallationId;
}

export interface RepositoryRequest extends InstallationRequest {
  readonly repository: string;
}

export interface GitHubImportRequest extends RepositoryRequest {
  readonly branch: string;
}

function ensureInstallationId(value: GitHubInstallationId): void {
  if (
    (typeof value === 'number' && (!Number.isSafeInteger(value) || value <= 0)) ||
    (typeof value === 'string' && (!value || value.includes('\0')))
  ) {
    throw new GitHubSourceProviderError('authorization_failed');
  }
}

function ensureRepository(value: string): void {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)) {
    throw new GitHubSourceProviderError('repository_not_available');
  }
}

function ensureBranch(value: string): void {
  if (!value || value.includes('\0')) {
    throw new GitHubSourceProviderError('branch_not_available');
  }
}

function validateRepositories(value: readonly InstallationRepository[]): InstallationRepository[] {
  if (!Array.isArray(value)) throw new GitHubSourceProviderError('invalid_provider_response');
  const seen = new Set<string>();
  return value.map((repository) => {
    if (
      !repository ||
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository.fullName) ||
      !repository.defaultBranch ||
      seen.has(repository.fullName.toLocaleLowerCase('en-US'))
    ) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    seen.add(repository.fullName.toLocaleLowerCase('en-US'));
    return {
      ...(typeof repository.id === 'string' ? { id: repository.id } : {}),
      fullName: repository.fullName,
      defaultBranch: repository.defaultBranch,
      ...(typeof repository.private === 'boolean' ? { private: repository.private } : {}),
    };
  });
}

function branchSha(branch: InstallationBranch): string {
  if ('commitSha' in branch && typeof branch.commitSha === 'string') return branch.commitSha;
  if ('headSha' in branch && typeof branch.headSha === 'string') return branch.headSha;
  return '';
}

function validateBranches(value: readonly InstallationBranch[]): InstallationBranch[] {
  if (!Array.isArray(value)) throw new GitHubSourceProviderError('invalid_provider_response');
  const seen = new Set<string>();
  return value.map((branch) => {
    if (
      !branch ||
      !branch.name ||
      !FULL_COMMIT_SHA.test(branchSha(branch)) ||
      seen.has(branch.name)
    ) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    seen.add(branch.name);
    return 'commitSha' in branch && branch.commitSha
      ? { name: branch.name, commitSha: branch.commitSha }
      : { name: branch.name, headSha: branch.headSha };
  });
}

function installationRequest(
  request: InstallationRequest | GitHubInstallationId,
): InstallationRequest {
  return typeof request === 'object' ? request : { installationId: request };
}

function repositoryRequest(
  request: RepositoryRequest | GitHubInstallationId,
  repository?: string,
): RepositoryRequest {
  return typeof request === 'object'
    ? request
    : { installationId: request, repository: repository ?? '' };
}

function replay(chunks: readonly Uint8Array[]): AsyncIterable<Uint8Array> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield Uint8Array.from(chunk);
    },
  };
}

export class LiveGitHubSourceProvider {
  readonly #tokenProvider: InstallationTokenProvider;
  readonly #api: GitHubSourceApi;
  readonly #store: SourceObjectStore;

  constructor(dependencies: GitHubSourceProviderDependencies) {
    this.#tokenProvider = dependencies.tokenProvider;
    this.#api = dependencies.api;
    this.#store = dependencies.store;
  }

  async #token(installationId: GitHubInstallationId): Promise<string> {
    ensureInstallationId(installationId);
    try {
      const token = await this.#tokenProvider.mintInstallationToken(installationId);
      if (!token) throw new Error('empty token');
      return token;
    } catch {
      throw new GitHubSourceProviderError('authorization_failed');
    }
  }

  async #repositories(
    token: string,
    installationId: GitHubInstallationId,
  ): Promise<InstallationRepository[]> {
    try {
      return validateRepositories(await this.#api.listRepositories(token, installationId));
    } catch (error) {
      if (error instanceof GitHubSourceProviderError) {
        throw new GitHubSourceProviderError(error.code, 'list_repositories');
      }
      throw new GitHubSourceProviderError('provider_unavailable', 'list_repositories');
    }
  }

  async #branches(token: string, repository: string): Promise<InstallationBranch[]> {
    try {
      return validateBranches(await this.#api.listBranches(token, repository));
    } catch (error) {
      if (error instanceof GitHubSourceProviderError) {
        throw new GitHubSourceProviderError(error.code, 'list_branches');
      }
      throw new GitHubSourceProviderError('provider_unavailable', 'list_branches');
    }
  }

  async listRepositories(
    value: InstallationRequest | GitHubInstallationId,
  ): Promise<InstallationRepository[]> {
    const request = installationRequest(value);
    const token = await this.#token(request.installationId);
    return this.#repositories(token, request.installationId);
  }

  async listBranches(
    value: RepositoryRequest | GitHubInstallationId,
    repository?: string,
  ): Promise<InstallationBranch[]> {
    const request = repositoryRequest(value, repository);
    ensureRepository(request.repository);
    const token = await this.#token(request.installationId);
    const repositories = await this.#repositories(token, request.installationId);
    if (!repositories.some((candidate) => candidate.fullName === request.repository)) {
      throw new GitHubSourceProviderError('repository_not_available');
    }
    return this.#branches(token, request.repository);
  }

  async importRepository(request: GitHubImportRequest): Promise<SourceDescriptor> {
    ensureRepository(request.repository);
    ensureBranch(request.branch);
    const token = await this.#token(request.installationId);
    const repositories = await this.#repositories(token, request.installationId);
    if (!repositories.some((candidate) => candidate.fullName === request.repository)) {
      throw new GitHubSourceProviderError('repository_not_available');
    }
    const branches = await this.#branches(token, request.repository);
    if (!branches.some((candidate) => candidate.name === request.branch)) {
      throw new GitHubSourceProviderError('branch_not_available');
    }

    let commitSha: string;
    let archive: AsyncIterable<Uint8Array>;
    try {
      const requestedBranch = branches.find((candidate) => candidate.name === request.branch);
      if (!requestedBranch) throw new GitHubSourceProviderError('branch_not_available');
      const compatibleApi = this.#api as GitHubSourceApi & {
        readonly resolveBranch?: GitHubSourceApi['resolveBranch'];
        readonly fetchArchive?: GitHubSourceApi['fetchArchive'];
        readonly getArchive?: (
          token: string,
          repository: string,
          commitSha: string,
        ) => Promise<{ readonly body: AsyncIterable<Uint8Array>; readonly mediaType: string }>;
      };
      const resolved = compatibleApi.resolveBranch
        ? await compatibleApi.resolveBranch(token, request.repository, request.branch)
        : { commitSha: branchSha(requestedBranch) };
      if (!FULL_COMMIT_SHA.test(resolved.commitSha)) {
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
      commitSha = resolved.commitSha;
      if (compatibleApi.fetchArchive) {
        archive = await compatibleApi.fetchArchive(token, request.repository, commitSha);
      } else if (compatibleApi.getArchive) {
        const result = await compatibleApi.getArchive(token, request.repository, commitSha);
        if (result.mediaType !== 'application/zip') {
          throw new GitHubSourceProviderError('invalid_provider_response');
        }
        archive = result.body;
      } else {
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
    } catch (error) {
      if (error instanceof GitHubSourceProviderError) throw error;
      throw new GitHubSourceProviderError('provider_unavailable');
    }

    const chunks: Uint8Array[] = [];
    const hash = createHash('sha256');
    let sizeBytes = 0;
    try {
      for await (const sourceChunk of archive) {
        if (!(sourceChunk instanceof Uint8Array)) {
          throw new GitHubSourceProviderError('invalid_provider_response');
        }
        const chunk = Uint8Array.from(sourceChunk);
        sizeBytes += chunk.byteLength;
        if (!Number.isSafeInteger(sizeBytes)) {
          throw new GitHubSourceProviderError('invalid_provider_response');
        }
        if (sizeBytes > MAX_GITHUB_ARCHIVE_BYTES) {
          throw new GitHubSourceProviderError('archive_too_large');
        }
        hash.update(chunk);
        chunks.push(chunk);
      }
    } catch (error) {
      if (error instanceof GitHubSourceProviderError) throw error;
      throw new GitHubSourceProviderError('provider_unavailable');
    }
    const sha256 = hash.digest('hex');
    const key = `sources/sha256/${sha256}.zip`;

    let stored: { readonly bucket: string; readonly artifactId: string };
    try {
      stored = await this.#store.putImmutable({
        key,
        chunks,
        body: replay(chunks),
        sha256,
        sizeBytes,
        mediaType: 'application/zip',
        metadata: {
          repository: request.repository,
          branch: request.branch,
          commitSha,
        },
      });
    } catch {
      throw new GitHubSourceProviderError('storage_unavailable');
    }
    if (!stored.bucket || !stored.artifactId) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }

    return SourceDescriptorSchema.parse({
      kind: 'github',
      repository: request.repository,
      branch: request.branch,
      commitSha,
      bundle: {
        artifactId: stored.artifactId,
        kind: 'source',
        bucket: stored.bucket,
        key,
        sha256,
        sizeBytes,
        mediaType: 'application/zip',
      },
    });
  }

  async importSource(request: GitHubImportRequest): Promise<{
    readonly descriptor: SourceDescriptor;
    readonly artifact: SourceDescriptor['bundle'];
  }> {
    const descriptor = await this.importRepository(request);
    return { descriptor, artifact: descriptor.bundle };
  }
}

export function createGitHubSourceProvider(
  dependencies: GitHubSourceProviderDependencies,
): LiveGitHubSourceProvider {
  const compatible = dependencies as GitHubSourceProviderDependencies & {
    readonly tokenProvider: InstallationTokenProvider & {
      readonly getInstallationToken?: (installationId: GitHubInstallationId) => Promise<string>;
    };
    readonly objectStore?: SourceObjectStore;
  };
  const rawTokenProvider = compatible.tokenProvider as unknown as {
    readonly mintInstallationToken?: (installationId: GitHubInstallationId) => Promise<string>;
    readonly getInstallationToken?: (installationId: GitHubInstallationId) => Promise<string>;
  };
  const tokenProvider: InstallationTokenProvider = rawTokenProvider.mintInstallationToken
    ? { mintInstallationToken: rawTokenProvider.mintInstallationToken.bind(rawTokenProvider) }
    : {
        mintInstallationToken: (installationId) => {
          if (!rawTokenProvider.getInstallationToken) {
            throw new GitHubSourceProviderError('authorization_failed');
          }
          return rawTokenProvider.getInstallationToken(installationId);
        },
      };
  const store = compatible.store ?? compatible.objectStore;
  if (!store) throw new GitHubSourceProviderError('storage_unavailable');
  return new LiveGitHubSourceProvider({ tokenProvider, api: compatible.api, store });
}
