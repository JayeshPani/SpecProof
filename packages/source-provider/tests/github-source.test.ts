import { describe, expect, it } from 'vitest';

import {
  DEFAULT_GITHUB_ARCHIVE_LIMIT_BYTES,
  GitHubSourceProviderError,
  createGitHubSourceProvider,
  sha256ArchiveBytes,
  type GitHubSourceApi,
  type InstallationTokenProvider,
  type SourceObjectStore,
  type StagedSourceUpload,
} from '../src/index.js';

const installationId = 'installation-one';
const repository = 'jayesh/sample-auth-app';
const branch = 'feature/password-reset';
const listedSha = 'a'.repeat(40);
const resolvedSha = 'b'.repeat(40);
const token = 'github-installation-secret-token';

function stream(...parts: string[]): AsyncIterable<Uint8Array> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const part of parts) yield new TextEncoder().encode(part);
    },
  };
}

interface HarnessOptions {
  readonly maxArchiveBytes?: number;
  readonly api?: Partial<GitHubSourceApi>;
  readonly upload?: Partial<StagedSourceUpload>;
  readonly objectStore?: Partial<SourceObjectStore>;
}

function createHarness(options: HarnessOptions = {}) {
  const apiCalls: Array<{ method: string; token: string; value?: unknown }> = [];
  const uploadCalls: Array<{ method: string; value?: unknown }> = [];
  const written: Uint8Array[] = [];
  let abortCount = 0;
  const tokenProvider: InstallationTokenProvider = {
    async getInstallationToken(requestedInstallationId) {
      expect(requestedInstallationId).toBe(installationId);
      return token;
    },
  };
  const api: GitHubSourceApi = {
    async listRepositories(receivedToken) {
      apiCalls.push({ method: 'listRepositories', token: receivedToken });
      return [
        { id: 'repo-1', fullName: repository, defaultBranch: 'main', private: true },
        {
          id: 'repo-2',
          fullName: 'jayesh/another-repository',
          defaultBranch: 'main',
          private: false,
        },
      ];
    },
    async listBranches(receivedToken, requestedRepository) {
      apiCalls.push({ method: 'listBranches', token: receivedToken, value: requestedRepository });
      return [
        { name: branch, headSha: listedSha },
        { name: 'main', headSha: 'c'.repeat(40) },
      ];
    },
    async getArchive(receivedToken, requestedRepository, commitSha) {
      apiCalls.push({
        method: 'getArchive',
        token: receivedToken,
        value: [requestedRepository, commitSha],
      });
      return { body: stream('immutable-', 'archive-bytes'), mediaType: 'application/zip' };
    },
    ...options.api,
  };
  const upload: StagedSourceUpload = {
    async write(chunk) {
      uploadCalls.push({ method: 'write', value: chunk.byteLength });
      written.push(Uint8Array.from(chunk));
    },
    async commit(input) {
      uploadCalls.push({ method: 'commit', value: input });
      return { bucket: 'specproof-source', artifactId: `source-${input.sha256.slice(0, 12)}` };
    },
    async abort() {
      abortCount += 1;
      uploadCalls.push({ method: 'abort' });
    },
    ...options.upload,
  };
  const objectStore: SourceObjectStore = {
    async beginImmutableUpload(input) {
      uploadCalls.push({ method: 'begin', value: input });
      return upload;
    },
    ...options.objectStore,
  };
  return {
    provider: createGitHubSourceProvider({
      tokenProvider,
      api,
      objectStore,
      ...(options.maxArchiveBytes === undefined
        ? {}
        : { maxArchiveBytes: options.maxArchiveBytes }),
    }),
    apiCalls,
    uploadCalls,
    written,
    get abortCount() {
      return abortCount;
    },
  };
}

describe('live GitHub source provider', () => {
  it('lists only installation-scoped repositories and full-SHA branches', async () => {
    const { provider } = createHarness();

    await expect(provider.listRepositories(installationId)).resolves.toHaveLength(2);
    await expect(provider.listBranches(installationId, repository)).resolves.toEqual([
      { name: branch, headSha: listedSha },
      { name: 'main', headSha: 'c'.repeat(40) },
    ]);
    await expect(
      provider.listBranches(installationId, 'attacker/not-installed'),
    ).rejects.toMatchObject({ code: 'repository_not_available' });
  });

  it('rejects malformed full-SHA branch responses with a fixed safe error', async () => {
    const { provider } = createHarness({
      api: {
        async listBranches() {
          return [{ name: branch, headSha: 'main' }];
        },
      },
    });

    await expect(provider.listBranches(installationId, repository)).rejects.toEqual(
      new GitHubSourceProviderError('invalid_provider_response', 'list_branches'),
    );
  });

  it('re-resolves at import, streams with backpressure, and finalizes under the content digest', async () => {
    let currentSha = listedSha;
    let acknowledgedWrites = 0;
    const bytes = new TextEncoder().encode('immutable-archive-bytes');
    const digest = sha256ArchiveBytes(bytes);
    const harness = createHarness({
      api: {
        async listBranches() {
          return [{ name: branch, headSha: currentSha }];
        },
        async getArchive(_token, requestedRepository, commitSha) {
          expect([requestedRepository, commitSha]).toEqual([repository, resolvedSha]);
          return {
            mediaType: 'application/zip',
            body: {
              async *[Symbol.asyncIterator]() {
                yield new TextEncoder().encode('immutable-');
                expect(acknowledgedWrites).toBe(1);
                yield new TextEncoder().encode('archive-bytes');
              },
            },
          };
        },
      },
      upload: {
        async write(chunk) {
          await Promise.resolve();
          acknowledgedWrites += 1;
          harness.written.push(Uint8Array.from(chunk));
        },
      },
    });

    await harness.provider.listBranches(installationId, repository);
    currentSha = resolvedSha;
    const imported = await harness.provider.importSource({ installationId, repository, branch });

    expect(harness.uploadCalls.map((call) => call.method)).toEqual(['begin', 'commit']);
    expect(harness.uploadCalls.at(-1)?.value).toMatchObject({
      key: `sources/sha256/${digest}.zip`,
      sha256: digest,
      sizeBytes: bytes.byteLength,
      mediaType: 'application/zip',
    });
    expect(imported.descriptor).toMatchObject({
      kind: 'github',
      repository,
      branch,
      commitSha: resolvedSha,
      bundle: imported.artifact,
    });
    expect(imported.artifact).toMatchObject({
      key: `sources/sha256/${digest}.zip`,
      sha256: digest,
      sizeBytes: bytes.byteLength,
    });
  });

  it('rejects unknown branches before archive or storage access', async () => {
    const harness = createHarness();

    await expect(
      harness.provider.importSource({ installationId, repository, branch: 'missing' }),
    ).rejects.toMatchObject({ code: 'branch_not_available' });
    expect(harness.apiCalls.map((call) => call.method)).not.toContain('getArchive');
    expect(harness.uploadCalls).toEqual([]);
  });

  it('checks the 500 MB ceiling before copying or writing an oversized chunk and aborts staging', async () => {
    expect(DEFAULT_GITHUB_ARCHIVE_LIMIT_BYTES).toBe(500 * 1024 * 1024);
    const harness = createHarness({
      maxArchiveBytes: 4,
      api: {
        async getArchive() {
          return {
            body: {
              async *[Symbol.asyncIterator]() {
                yield new Uint8Array(5);
              },
            },
            mediaType: 'application/zip',
          };
        },
      },
      upload: {
        async write() {
          // Isolate provider-side measurement; the storage port receives the original chunk.
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).rejects.toMatchObject({ code: 'archive_too_large' });
    expect(harness.written).toEqual([]);
    expect(harness.abortCount).toBe(1);
  });

  it('keeps the token outside storage and results and redacts raw API errors', async () => {
    const success = createHarness();
    const imported = await success.provider.importSource({ installationId, repository, branch });
    expect(JSON.stringify({ imported, uploadCalls: success.uploadCalls })).not.toContain(token);

    const failure = createHarness({
      api: {
        async getArchive() {
          throw new Error(`provider said 500 token=${token} raw={private}`);
        },
      },
    });
    const error = await failure.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GitHubSourceProviderError);
    expect(error).toMatchObject({ code: 'provider_unavailable' });
    expect(String(error)).not.toContain(token);
    expect(String(error)).not.toContain('private');
  });

  it('aborts and returns a fixed error for malformed successful store output', async () => {
    const harness = createHarness({
      upload: {
        async commit() {
          return { bucket: '', artifactId: 'raw-invalid-store-value' };
        },
      },
    });

    const error = await harness.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(String(error)).not.toContain('raw-invalid-store-value');
    expect(harness.abortCount).toBe(1);
  });

  it('closes the archive iterator when staging cannot start', async () => {
    let closed = 0;
    const harness = createHarness({
      api: {
        async getArchive() {
          return {
            mediaType: 'application/zip',
            body: {
              [Symbol.asyncIterator]() {
                return {
                  async next() {
                    return { done: false as const, value: new Uint8Array([1]) };
                  },
                  async return() {
                    closed += 1;
                    return { done: true as const, value: undefined };
                  },
                };
              },
            },
          };
        },
      },
      objectStore: {
        async beginImmutableUpload() {
          throw new Error('raw storage response');
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).rejects.toEqual(new GitHubSourceProviderError('storage_unavailable'));
    expect(closed).toBe(1);
  });

  it('closes the iterator and aborts staging on an early archive rejection', async () => {
    let closed = 0;
    const harness = createHarness({
      maxArchiveBytes: 1,
      api: {
        async getArchive() {
          return {
            mediaType: 'application/zip',
            body: {
              [Symbol.asyncIterator]() {
                return {
                  async next() {
                    return { done: false as const, value: new Uint8Array(2) };
                  },
                  async return() {
                    closed += 1;
                    return { done: true as const, value: undefined };
                  },
                };
              },
            },
          };
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).rejects.toMatchObject({ code: 'archive_too_large' });
    expect(closed).toBe(1);
    expect(harness.abortCount).toBe(1);
  });

  it.each([
    ['null result', () => null],
    [
      'throwing done getter',
      () =>
        Object.defineProperty({}, 'done', {
          get() {
            throw new Error('raw iterator getter');
          },
        }),
    ],
  ])('redacts a malformed iterator %s and performs cleanup', async (_label, result) => {
    let closed = 0;
    const harness = createHarness({
      api: {
        async getArchive() {
          return {
            mediaType: 'application/zip',
            body: {
              [Symbol.asyncIterator]() {
                return {
                  async next() {
                    return result() as IteratorResult<Uint8Array>;
                  },
                  async return() {
                    closed += 1;
                    return { done: true as const, value: undefined };
                  },
                };
              },
            },
          };
        },
      },
    });

    const error = await harness.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(String(error)).not.toContain('raw iterator getter');
    expect(closed).toBe(1);
    expect(harness.abortCount).toBe(1);
  });

  it('redacts throwing getters in a successful store result and aborts', async () => {
    const harness = createHarness({
      upload: {
        async commit() {
          return Object.defineProperty({ artifactId: 'source-1' }, 'bucket', {
            get() {
              throw new Error('raw store getter');
            },
          }) as { bucket: string; artifactId: string };
        },
      },
    });

    const error = await harness.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(String(error)).not.toContain('raw store getter');
    expect(harness.abortCount).toBe(1);
  });

  it('rejects nonprimitive repository and branch response fields', async () => {
    const badRepository = createHarness({
      api: {
        async listRepositories() {
          return [
            {
              id: { secret: 'raw' } as unknown as string,
              fullName: repository,
              defaultBranch: 'main',
              private: true,
            },
          ];
        },
      },
    });
    await expect(badRepository.provider.listRepositories(installationId)).rejects.toMatchObject({
      code: 'invalid_provider_response',
    });

    const badBranch = createHarness({
      api: {
        async listBranches() {
          return [
            {
              name: { secret: 'raw' } as unknown as string,
              headSha: new String(listedSha) as unknown as string,
            },
          ];
        },
      },
    });
    await expect(badBranch.provider.listBranches(installationId, repository)).rejects.toMatchObject(
      { code: 'invalid_provider_response' },
    );
  });

  it('snapshots repository and branch fields exactly once before validating and returning them', async () => {
    let repositoryReads = 0;
    let shaReads = 0;
    const stateful = createHarness({
      api: {
        async listRepositories() {
          let readsForThisObject = 0;
          return [
            Object.defineProperties(
              { id: 'repo-1', defaultBranch: 'main', private: true },
              {
                fullName: {
                  enumerable: true,
                  get() {
                    repositoryReads += 1;
                    readsForThisObject += 1;
                    return readsForThisObject === 1 ? repository : 'attacker/changed';
                  },
                },
              },
            ) as unknown as {
              id: string;
              fullName: string;
              defaultBranch: string;
              private: boolean;
            },
          ];
        },
        async listBranches() {
          return [
            Object.defineProperty({ name: branch }, 'headSha', {
              enumerable: true,
              get() {
                shaReads += 1;
                return shaReads === 1 ? listedSha : 'd'.repeat(40);
              },
            }) as { name: string; headSha: string },
          ];
        },
      },
    });

    await expect(stateful.provider.listRepositories(installationId)).resolves.toEqual([
      { id: 'repo-1', fullName: repository, defaultBranch: 'main', private: true },
    ]);
    await expect(stateful.provider.listBranches(installationId, repository)).resolves.toEqual([
      { name: branch, headSha: listedSha },
    ]);
    expect(repositoryReads).toBe(2);
    expect(shaReads).toBe(1);
  });

  it('redacts hostile chunk traps, closes the iterator, and aborts staging', async () => {
    let closed = 0;
    const hostileChunk = new Proxy(new Uint8Array([1]), {
      getPrototypeOf() {
        throw new Error('raw chunk prototype trap');
      },
    });
    const harness = createHarness({
      api: {
        async getArchive() {
          return {
            mediaType: 'application/zip',
            body: {
              [Symbol.asyncIterator]() {
                return {
                  async next() {
                    return { done: false as const, value: hostileChunk };
                  },
                  async return() {
                    closed += 1;
                    return { done: true as const, value: undefined };
                  },
                };
              },
            },
          };
        },
      },
    });

    const error = await harness.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(String(error)).not.toContain('raw chunk prototype trap');
    expect(closed).toBe(1);
    expect(harness.abortCount).toBe(1);
  });

  it('ignores an overridable chunk-size property when accounting and hashing', async () => {
    let byteLengthReads = 0;
    const chunk = new Uint8Array([1]);
    Object.defineProperty(chunk, 'byteLength', {
      get() {
        byteLengthReads += 1;
        if (byteLengthReads > 1) throw new Error('raw repeated length read');
        return 1;
      },
    });
    const harness = createHarness({
      api: {
        async getArchive() {
          return {
            body: {
              async *[Symbol.asyncIterator]() {
                yield chunk;
              },
            },
            mediaType: 'application/zip',
          };
        },
      },
      upload: {
        async write() {
          // Isolate provider-side measurement; the storage port receives the original chunk.
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).resolves.toMatchObject({ artifact: { sizeBytes: 1 } });
    expect(byteLengthReads).toBe(0);
  });

  it('best-effort aborts a partial upload handle whose write method is missing', async () => {
    let partialAbortCount = 0;
    const harness = createHarness({
      objectStore: {
        async beginImmutableUpload() {
          return {
            async abort() {
              partialAbortCount += 1;
            },
            async commit() {
              throw new Error('must not commit');
            },
          } as unknown as StagedSourceUpload;
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).rejects.toEqual(new GitHubSourceProviderError('storage_unavailable'));
    expect(partialAbortCount).toBe(1);
  });

  it('redacts a hostile proxy thrown by the archive API without inspecting its prototype', async () => {
    const hostileFailure = new Proxy(
      {},
      {
        getPrototypeOf() {
          throw new Error('raw prototype trap secret');
        },
      },
    );
    const harness = createHarness({
      api: {
        async getArchive() {
          throw hostileFailure;
        },
      },
    });

    const error = await harness.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('provider_unavailable'));
    expect(String(error)).not.toContain('prototype trap');
  });

  it('uses the intrinsic typed-array byte length instead of an overridable property', async () => {
    const chunk = new Uint8Array([1, 2, 3]);
    Object.defineProperty(chunk, 'byteLength', { get: () => 0 });
    const harness = createHarness({
      maxArchiveBytes: 2,
      api: {
        async getArchive() {
          return {
            body: {
              async *[Symbol.asyncIterator]() {
                yield chunk;
              },
            },
            mediaType: 'application/zip',
          };
        },
      },
      upload: { async write() {} },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).rejects.toMatchObject({ code: 'archive_too_large' });
    expect(harness.abortCount).toBe(1);
  });

  it('snapshots every import request field once and reuses only those validated values', async () => {
    const reads = { installationId: 0, repository: 0, branch: 0 };
    const request = Object.defineProperties(
      {},
      {
        installationId: {
          get() {
            reads.installationId += 1;
            return reads.installationId === 1 ? installationId : 'attacker-installation';
          },
        },
        repository: {
          get() {
            reads.repository += 1;
            return reads.repository === 1 ? repository : 'attacker/changed';
          },
        },
        branch: {
          get() {
            reads.branch += 1;
            return reads.branch === 1 ? branch : 'attacker-branch';
          },
        },
      },
    ) as { installationId: string; repository: string; branch: string };
    const harness = createHarness();

    await expect(harness.provider.importSource(request)).resolves.toMatchObject({
      descriptor: { repository, branch, commitSha: listedSha },
    });
    expect(reads).toEqual({ installationId: 1, repository: 1, branch: 1 });
  });

  it('redacts a throwing import-request getter before any dependency call', async () => {
    const harness = createHarness();
    const request = Object.defineProperty({ installationId, branch }, 'repository', {
      get() {
        throw new Error('raw request getter secret');
      },
    }) as { installationId: string; repository: string; branch: string };

    const error = await harness.provider.importSource(request).catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(String(error)).not.toContain('request getter');
    expect(harness.apiCalls).toEqual([]);
  });

  it('rejects noncanonical store identifiers instead of returning mismatched artifacts', async () => {
    const harness = createHarness({
      upload: {
        async commit() {
          return { bucket: ' specproof-source ', artifactId: ' source-1 ' };
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).rejects.toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(harness.abortCount).toBe(1);
  });

  it('snapshots the iterator next method once before staged consumption', async () => {
    let nextReads = 0;
    let emitted = false;
    const harness = createHarness({
      api: {
        async getArchive() {
          return {
            mediaType: 'application/zip',
            body: {
              [Symbol.asyncIterator]() {
                return Object.defineProperties(
                  {},
                  {
                    next: {
                      get() {
                        nextReads += 1;
                        if (nextReads > 1) throw new Error('raw repeated next getter');
                        return async () => {
                          if (emitted) return { done: true as const, value: undefined };
                          emitted = true;
                          return { done: false as const, value: new Uint8Array([1]) };
                        };
                      },
                    },
                    return: { value: async () => ({ done: true as const, value: undefined }) },
                  },
                ) as AsyncIterator<Uint8Array>;
              },
            },
          };
        },
      },
    });

    await expect(
      harness.provider.importSource({ installationId, repository, branch }),
    ).resolves.toMatchObject({ artifact: { sizeBytes: 1 } });
    expect(nextReads).toBe(1);
  });

  it('best-effort closes an iterator when acquiring its next method fails', async () => {
    let closed = 0;
    const harness = createHarness({
      api: {
        async getArchive() {
          return {
            mediaType: 'application/zip',
            body: {
              [Symbol.asyncIterator]() {
                return Object.defineProperties(
                  {},
                  {
                    return: {
                      value: async () => {
                        closed += 1;
                        return { done: true as const, value: undefined };
                      },
                    },
                    next: {
                      get() {
                        throw new Error('raw next getter secret');
                      },
                    },
                  },
                ) as AsyncIterator<Uint8Array>;
              },
            },
          };
        },
      },
    });

    const error = await harness.provider
      .importSource({ installationId, repository, branch })
      .catch((caught: unknown) => caught);
    expect(error).toEqual(new GitHubSourceProviderError('invalid_provider_response'));
    expect(String(error)).not.toContain('next getter');
    expect(closed).toBe(1);
    expect(harness.uploadCalls).toEqual([]);
  });

  it('rejects noncanonical request and API branch names before storing metadata', async () => {
    const requestBranch = createHarness();
    await expect(
      requestBranch.provider.importSource({
        installationId,
        repository,
        branch: ` ${branch} `,
      }),
    ).rejects.toMatchObject({ code: 'branch_not_available' });
    expect(requestBranch.apiCalls).toEqual([]);
    expect(requestBranch.uploadCalls).toEqual([]);

    const apiBranch = createHarness({
      api: {
        async listBranches() {
          return [{ name: ` ${branch} `, headSha: listedSha }];
        },
      },
    });
    await expect(apiBranch.provider.listBranches(installationId, repository)).rejects.toMatchObject(
      { code: 'invalid_provider_response' },
    );
    expect(apiBranch.uploadCalls).toEqual([]);
  });
});
