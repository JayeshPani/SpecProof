import { createHash } from 'node:crypto';

import {
  SourceDescriptorSchema,
  type ArtifactReference,
  type SourceDescriptor,
} from '@specproof/contracts';

const FULL_COMMIT_SHA = /^[0-9a-f]{40}$/;
const TYPED_ARRAY_BYTE_LENGTH_GETTER = Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype) as object,
  'byteLength',
)?.get;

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
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value.length > 255 ||
    value.includes('\0')
  ) {
    throw new GitHubSourceProviderError('branch_not_available');
  }
}

function snapshotImportRequest(value: GitHubImportRequest): GitHubImportRequest {
  let installationId: unknown;
  let repository: unknown;
  let branch: unknown;
  try {
    if (!value || typeof value !== 'object') throw new Error('invalid import request');
    installationId = value.installationId;
    repository = value.repository;
    branch = value.branch;
  } catch {
    throw new GitHubSourceProviderError('invalid_provider_response');
  }
  if (
    typeof installationId !== 'string' ||
    typeof repository !== 'string' ||
    typeof branch !== 'string'
  ) {
    throw new GitHubSourceProviderError('invalid_provider_response');
  }
  validateInstallationId(installationId);
  validateRepositoryName(repository);
  validateBranchName(branch);
  return { installationId, repository, branch };
}

function intrinsicByteLength(value: Uint8Array): number {
  if (!TYPED_ARRAY_BYTE_LENGTH_GETTER) throw new Error('typed array intrinsic unavailable');
  return Reflect.apply(TYPED_ARRAY_BYTE_LENGTH_GETTER, value, []) as number;
}

function validateRepositories(value: readonly InstallationRepository[]): InstallationRepository[] {
  if (!Array.isArray(value)) throw new GitHubSourceProviderError('invalid_provider_response');
  const seen = new Set<string>();
  return value.map((repository) => {
    let id: unknown;
    let fullName: unknown;
    let defaultBranch: unknown;
    let isPrivate: unknown;
    try {
      if (!repository || typeof repository !== 'object') throw new Error('invalid repository');
      id = repository.id;
      fullName = repository.fullName;
      defaultBranch = repository.defaultBranch;
      isPrivate = repository.private;
    } catch {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    const folded = typeof fullName === 'string' ? fullName.toLocaleLowerCase('en-US') : undefined;
    if (
      typeof id !== 'string' ||
      !id ||
      typeof fullName !== 'string' ||
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName) ||
      typeof defaultBranch !== 'string' ||
      !defaultBranch ||
      defaultBranch.length > 255 ||
      typeof isPrivate !== 'boolean' ||
      !folded ||
      seen.has(folded)
    ) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    seen.add(folded);
    return {
      id,
      fullName,
      defaultBranch,
      private: isPrivate,
    };
  });
}

function validateBranches(value: readonly InstallationBranch[]): InstallationBranch[] {
  if (!Array.isArray(value)) throw new GitHubSourceProviderError('invalid_provider_response');
  const seen = new Set<string>();
  return value.map((branch) => {
    let name: unknown;
    let headSha: unknown;
    try {
      if (!branch || typeof branch !== 'object') throw new Error('invalid branch');
      name = branch.name;
      headSha = branch.headSha;
    } catch {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    if (
      typeof name !== 'string' ||
      !name ||
      name !== name.trim() ||
      name.length > 255 ||
      typeof headSha !== 'string' ||
      !FULL_COMMIT_SHA.test(headSha) ||
      seen.has(name)
    ) {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    seen.add(name);
    return { name, headSha };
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
    const selection = snapshotImportRequest(request);
    const token = await this.#token(selection.installationId);
    const repositories = await this.#repositories(token);
    if (!repositories.some((candidate) => candidate.fullName === selection.repository)) {
      throw new GitHubSourceProviderError('repository_not_available');
    }
    const branches = await this.#branches(token, selection.repository);
    const resolved = branches.find((candidate) => candidate.name === selection.branch);
    if (!resolved) throw new GitHubSourceProviderError('branch_not_available');

    let archiveResponse: unknown;
    try {
      archiveResponse = await this.#api.getArchive(token, selection.repository, resolved.headSha);
    } catch {
      throw new GitHubSourceProviderError('provider_unavailable');
    }

    let iteratorFactory: () => AsyncIterator<Uint8Array>;
    let iteratorReceiver: AsyncIterable<Uint8Array>;
    try {
      if (!archiveResponse || typeof archiveResponse !== 'object') {
        throw new Error('invalid archive response');
      }
      const response = archiveResponse as { readonly mediaType?: unknown; readonly body?: unknown };
      const mediaType = response.mediaType;
      const body = response.body;
      if (
        mediaType !== 'application/zip' ||
        !body ||
        (typeof body !== 'object' && typeof body !== 'function')
      ) {
        throw new Error('invalid archive response');
      }
      const factory = (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator];
      if (typeof factory !== 'function') throw new Error('invalid archive iterator');
      iteratorFactory = factory;
      iteratorReceiver = body as AsyncIterable<Uint8Array>;
    } catch {
      throw new GitHubSourceProviderError('invalid_provider_response');
    }

    let iterator: AsyncIterator<Uint8Array>;
    let partialIteratorClose: (() => Promise<IteratorResult<Uint8Array>>) | undefined;
    try {
      const receiver = iteratorFactory.call(iteratorReceiver);
      if (!receiver || (typeof receiver !== 'object' && typeof receiver !== 'function')) {
        throw new Error('invalid iterator');
      }
      const close = receiver.return;
      if (typeof close === 'function') {
        partialIteratorClose = () => Promise.resolve(close.call(receiver));
      }
      const next = receiver.next;
      if (typeof next !== 'function') throw new Error('invalid iterator next');
      iterator = {
        next: () => Promise.resolve(next.call(receiver)),
        ...(partialIteratorClose ? { return: partialIteratorClose } : {}),
      };
    } catch {
      try {
        await partialIteratorClose?.();
      } catch {
        // Partial iterator cleanup is best-effort.
      }
      throw new GitHubSourceProviderError('invalid_provider_response');
    }

    let upload: StagedSourceUpload;
    let rawUpload: unknown;
    let partialAbort: (() => Promise<void>) | undefined;
    try {
      rawUpload = await this.#objectStore.beginImmutableUpload({ mediaType: 'application/zip' });
      if (!rawUpload || (typeof rawUpload !== 'object' && typeof rawUpload !== 'function')) {
        throw new Error('invalid upload');
      }
      const receiver = rawUpload as StagedSourceUpload;
      const abort = receiver.abort;
      if (typeof abort !== 'function') throw new Error('invalid upload abort');
      partialAbort = () => Promise.resolve(abort.call(receiver));
      const write = receiver.write;
      const commit = receiver.commit;
      if (typeof write !== 'function' || typeof commit !== 'function') {
        throw new Error('invalid upload methods');
      }
      upload = {
        write: (chunk) => Promise.resolve(write.call(receiver, chunk)),
        commit: (input) => Promise.resolve(commit.call(receiver, input)),
        abort: partialAbort,
      };
    } catch {
      try {
        await partialAbort?.();
      } catch {
        // Partial staging cleanup is best-effort.
      }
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
      let chunkValue: unknown;
      try {
        if (!item || typeof item !== 'object') throw new Error('invalid iterator result');
        const result = item as { readonly done?: unknown; readonly value?: unknown };
        done = result.done as boolean | undefined;
        if (done !== undefined && typeof done !== 'boolean') {
          throw new Error('invalid iterator done value');
        }
        if (!done) chunkValue = result.value;
      } catch {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
      if (done) break;
      let chunk: Uint8Array;
      let chunkSize: number;
      try {
        if (!(chunkValue instanceof Uint8Array)) throw new Error('invalid chunk');
        chunk = chunkValue;
        chunkSize = intrinsicByteLength(chunk);
        if (!Number.isSafeInteger(chunkSize) || chunkSize < 0) {
          throw new Error('invalid chunk size');
        }
      } catch {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
      if (chunkSize > this.#maxArchiveBytes - sizeBytes) {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('archive_too_large');
      }
      sizeBytes += chunkSize;
      try {
        hash.update(chunk);
      } catch {
        await cleanupEarlyExit(iterator, upload);
        throw new GitHubSourceProviderError('invalid_provider_response');
      }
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
          repository: selection.repository,
          branch: selection.branch,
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
      if (
        typeof bucket !== 'string' ||
        !bucket ||
        bucket !== bucket.trim() ||
        typeof artifactId !== 'string' ||
        !artifactId ||
        artifactId !== artifactId.trim()
      ) {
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
      repository: selection.repository,
      branch: selection.branch,
      commitSha: resolved.headSha,
      bundle: artifact,
    });
    if (!parsed.success || parsed.data.kind !== 'github') {
      await safeAbort(upload);
      throw new GitHubSourceProviderError('invalid_provider_response');
    }
    return { descriptor: parsed.data, artifact: parsed.data.bundle };
  }
}

export function createGitHubSourceProvider(
  dependencies: GitHubSourceProviderDependencies,
): LiveGitHubSourceProvider {
  return new LiveGitHubSourceProvider(dependencies);
}
