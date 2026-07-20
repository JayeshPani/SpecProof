import { createHash } from 'node:crypto';

import type { ArtifactReference } from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import * as sourceProviderModule from '../src/index.js';

import {
  DEFAULT_ARCHIVE_LIMITS,
  createGitHubDescriptor,
  createZipDescriptor,
  sha256ArchiveBytes,
  validateArchiveManifest,
} from '../src/index.js';

interface TestRepository {
  readonly id: string;
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly private: boolean;
}

interface TestBranch {
  readonly name: string;
  readonly headSha: string;
}

interface TestArchive {
  readonly body: AsyncIterable<Uint8Array>;
  readonly mediaType: string;
}

interface TestStoredObjectInput {
  readonly key: string;
  readonly body: AsyncIterable<Uint8Array>;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly mediaType: string;
}

interface TestGitHubSourceProvider {
  listRepositories(installationId: string): Promise<readonly TestRepository[]>;
  listBranches(installationId: string, repository: string): Promise<readonly TestBranch[]>;
  importSource(input: {
    readonly installationId: string;
    readonly repository: string;
    readonly branch: string;
  }): Promise<{
    readonly descriptor: {
      readonly kind: 'github';
      readonly repository: string;
      readonly branch: string;
      readonly commitSha: string;
      readonly bundle: ArtifactReference;
    };
    readonly artifact: ArtifactReference;
  }>;
}

type TestProviderFactory = (dependencies: {
  readonly tokenProvider: {
    getInstallationToken(installationId: string): Promise<string>;
  };
  readonly api: {
    listRepositories(token: string): Promise<readonly TestRepository[]>;
    listBranches(token: string, repository: string): Promise<readonly TestBranch[]>;
    getArchive(token: string, repository: string, commitSha: string): Promise<TestArchive>;
  };
  readonly objectStore: {
    putImmutable(input: TestStoredObjectInput): Promise<{
      readonly artifactId: string;
      readonly bucket: string;
    }>;
  };
}) => TestGitHubSourceProvider;

const createGitHubSourceProvider = (
  sourceProviderModule as unknown as {
    readonly createGitHubSourceProvider?: TestProviderFactory;
  }
).createGitHubSourceProvider;

const repository = (
  fullName: string,
  defaultBranch = 'main',
  isPrivate = true,
): TestRepository => ({
  id: `repo-${fullName}`,
  fullName,
  defaultBranch,
  private: isPrivate,
});

const branch = (name: string, headSha: string): TestBranch => ({ name, headSha });

async function* chunks(...values: readonly string[]): AsyncIterable<Uint8Array> {
  for (const value of values) yield new TextEncoder().encode(value);
}

function bytesToText(values: readonly Uint8Array[]): string {
  return new TextDecoder().decode(Uint8Array.from(values.flatMap((value) => Array.from(value))));
}

function providerFrom(dependencies: Parameters<TestProviderFactory>[0]): TestGitHubSourceProvider {
  expect(createGitHubSourceProvider).toBeTypeOf('function');
  return createGitHubSourceProvider!(dependencies);
}

const bundle = (sha256 = 'a'.repeat(64)): ArtifactReference => ({
  artifactId: 'source-1',
  kind: 'source',
  bucket: 'specproof-artifacts',
  key: 'projects/p1/source.zip',
  sha256,
  sizeBytes: 100,
  mediaType: 'application/zip',
});

describe('immutable source ingestion', () => {
  it('accepts a bounded regular-file archive manifest', () => {
    expect(
      validateArchiveManifest([
        { path: 'app/auth.py', kind: 'file', compressedSize: 40, uncompressedSize: 100 },
        { path: 'tests/test_auth.py', kind: 'file', compressedSize: 60, uncompressedSize: 150 },
      ]),
    ).toEqual({ compressedBytes: 100, extractedBytes: 250, fileCount: 2 });
    expect(DEFAULT_ARCHIVE_LIMITS).toMatchObject({
      maxCompressedBytes: 500 * 1024 * 1024,
      maxExtractedBytes: 2 * 1024 * 1024 * 1024,
      maxFiles: 50_000,
    });
  });

  it.each([
    ['/etc/passwd', 'absolute'],
    ['../outside', 'parent'],
    ['app/../../outside', 'parent'],
    ['C:\\outside\\file.txt', 'absolute'],
  ])('rejects %s archive paths', (path) => {
    expect(() =>
      validateArchiveManifest([{ path, kind: 'file', compressedSize: 1, uncompressedSize: 1 }]),
    ).toThrow(new RegExp(path.includes('..') ? 'parent' : 'absolute', 'i'));
  });

  it('rejects links, expansion bombs, excessive files and oversized inputs', () => {
    expect(() =>
      validateArchiveManifest([
        {
          path: 'app/link',
          kind: 'symlink',
          linkTarget: '../../secret',
          compressedSize: 1,
          uncompressedSize: 1,
        },
      ]),
    ).toThrow(/link/i);
    expect(() =>
      validateArchiveManifest([
        { path: 'bomb.bin', kind: 'file', compressedSize: 1, uncompressedSize: 10_000 },
      ]),
    ).toThrow(/expansion/i);
    expect(() =>
      validateArchiveManifest(
        [{ path: 'a', kind: 'file', compressedSize: 1, uncompressedSize: 1 }],
        { ...DEFAULT_ARCHIVE_LIMITS, maxFiles: 0 },
      ),
    ).toThrow(/file count/i);
  });

  it('pins GitHub to a full commit and ZIP sources to their byte digest', () => {
    const github = createGitHubDescriptor({
      repository: 'jayesh/sample-auth-app',
      branch: 'feature/password-reset',
      commitSha: 'a'.repeat(40),
      bundle: bundle(),
    });
    expect(github).toMatchObject({ kind: 'github', commitSha: 'a'.repeat(40) });

    const bytes = new TextEncoder().encode('immutable zip bytes');
    const digest = sha256ArchiveBytes(bytes);
    expect(
      createZipDescriptor({ fileName: 'sample.zip', bytes, bundle: bundle(digest) }),
    ).toMatchObject({ kind: 'zip', zipDigest: digest });
    expect(() =>
      createZipDescriptor({ fileName: 'sample.zip', bytes, bundle: bundle('b'.repeat(64)) }),
    ).toThrow(/digest/i);
  });
});

describe('live GitHub source provider', () => {
  const installationOneSha = '1'.repeat(40);
  const installationTwoSha = '2'.repeat(40);

  function createHarness(options?: {
    readonly getArchive?: Parameters<TestProviderFactory>[0]['api']['getArchive'];
    readonly putImmutable?: Parameters<TestProviderFactory>[0]['objectStore']['putImmutable'];
  }) {
    const tokenByInstallation: Readonly<Record<string, string>> = {
      'installation-one': 'ghs_installation_one_secret',
      'installation-two': 'ghs_installation_two_secret',
    };
    const repositoriesByToken: Readonly<Record<string, readonly TestRepository[]>> = {
      ghs_installation_one_secret: [repository('acme/private-one')],
      ghs_installation_two_secret: [repository('other/private-two')],
    };
    const branchesByScope: Readonly<Record<string, readonly TestBranch[]>> = {
      'ghs_installation_one_secret:acme/private-one': [branch('main', installationOneSha)],
      'ghs_installation_two_secret:other/private-two': [branch('main', installationTwoSha)],
    };
    const tokenRequests: string[] = [];
    const repositoryTokens: string[] = [];
    const branchCalls: Array<{ token: string; repository: string }> = [];
    const archiveCalls: Array<{ token: string; repository: string; commitSha: string }> = [];
    const storedInputs: TestStoredObjectInput[] = [];
    const storedChunks: Uint8Array[][] = [];

    const dependencies: Parameters<TestProviderFactory>[0] = {
      tokenProvider: {
        async getInstallationToken(installationId) {
          tokenRequests.push(installationId);
          const token = tokenByInstallation[installationId];
          if (!token) throw new Error(`raw credential lookup failure: ${installationId}`);
          return token;
        },
      },
      api: {
        async listRepositories(token) {
          repositoryTokens.push(token);
          return repositoriesByToken[token] ?? [];
        },
        async listBranches(token, requestedRepository) {
          branchCalls.push({ token, repository: requestedRepository });
          return branchesByScope[`${token}:${requestedRepository}`] ?? [];
        },
        async getArchive(token, requestedRepository, commitSha) {
          archiveCalls.push({ token, repository: requestedRepository, commitSha });
          return (
            options?.getArchive?.(token, requestedRepository, commitSha) ?? {
              body: chunks('default archive'),
              mediaType: 'application/zip',
            }
          );
        },
      },
      objectStore: {
        async putImmutable(input) {
          if (options?.putImmutable) return options.putImmutable(input);
          storedInputs.push(input);
          const received: Uint8Array[] = [];
          for await (const value of input.body) received.push(value);
          storedChunks.push(received);
          return { artifactId: 'source-github-1', bucket: 'source-artifacts' };
        },
      },
    };

    return {
      provider: providerFrom(dependencies),
      dependencies,
      tokenRequests,
      repositoryTokens,
      branchCalls,
      archiveCalls,
      storedInputs,
      storedChunks,
    };
  }

  it('lists only repositories visible to the requested installation', async () => {
    const harness = createHarness();

    await expect(harness.provider.listRepositories('installation-one')).resolves.toEqual([
      repository('acme/private-one'),
    ]);
    await expect(harness.provider.listRepositories('installation-two')).resolves.toEqual([
      repository('other/private-two'),
    ]);
    expect(harness.tokenRequests).toEqual(['installation-one', 'installation-two']);
    expect(harness.repositoryTokens).toEqual([
      'ghs_installation_one_secret',
      'ghs_installation_two_secret',
    ]);
  });

  it('lists branches with full commit SHAs and rejects repositories outside the installation', async () => {
    const harness = createHarness();

    await expect(
      harness.provider.listBranches('installation-one', 'acme/private-one'),
    ).resolves.toEqual([branch('main', installationOneSha)]);
    expect(installationOneSha).toMatch(/^[0-9a-f]{40}$/);

    await expect(
      harness.provider.listBranches('installation-one', 'other/private-two'),
    ).rejects.toThrow('Repository is not available to this installation');
    expect(harness.branchCalls).toEqual([
      { token: 'ghs_installation_one_secret', repository: 'acme/private-one' },
    ]);
  });

  it('rejects branch results that are not pinned to full commit SHAs', async () => {
    const harness = createHarness();
    harness.dependencies.api.listBranches = async () => [branch('main', 'abc123')];

    await expect(
      harness.provider.listBranches('installation-one', 'acme/private-one'),
    ).rejects.toThrow('Unable to list GitHub branches');
  });

  it('re-resolves the branch, fetches the immutable SHA, and stream-hashes stored bytes', async () => {
    const initiallyListedSha = 'a'.repeat(40);
    const importedSha = 'b'.repeat(40);
    const archiveParts = ['immutable ', 'github ', 'archive bytes'];
    const archiveBytes = new TextEncoder().encode(archiveParts.join(''));
    const expectedDigest = createHash('sha256').update(archiveBytes).digest('hex');
    const harness = createHarness({
      async getArchive() {
        return { body: chunks(...archiveParts), mediaType: 'application/zip' };
      },
    });
    let branchResolution = initiallyListedSha;
    harness.dependencies.api.listBranches = async (token, requestedRepository) => {
      harness.branchCalls.push({ token, repository: requestedRepository });
      return [branch('main', branchResolution)];
    };

    await expect(
      harness.provider.listBranches('installation-one', 'acme/private-one'),
    ).resolves.toEqual([branch('main', initiallyListedSha)]);
    branchResolution = importedSha;

    const imported = await harness.provider.importSource({
      installationId: 'installation-one',
      repository: 'acme/private-one',
      branch: 'main',
    });

    expect(harness.archiveCalls).toEqual([
      {
        token: 'ghs_installation_one_secret',
        repository: 'acme/private-one',
        commitSha: importedSha,
      },
    ]);
    expect(harness.branchCalls).toHaveLength(2);
    expect(harness.storedInputs).toHaveLength(1);
    expect(harness.storedInputs[0]).toMatchObject({
      key: `sources/sha256/${expectedDigest}.zip`,
      sha256: expectedDigest,
      sizeBytes: archiveBytes.byteLength,
      mediaType: 'application/zip',
    });
    expect(bytesToText(harness.storedChunks[0] ?? [])).toBe(archiveParts.join(''));
    expect(imported.artifact).toEqual({
      artifactId: 'source-github-1',
      kind: 'source',
      bucket: 'source-artifacts',
      key: `sources/sha256/${expectedDigest}.zip`,
      sha256: expectedDigest,
      sizeBytes: archiveBytes.byteLength,
      mediaType: 'application/zip',
    });
    expect(imported.descriptor).toEqual({
      kind: 'github',
      repository: 'acme/private-one',
      branch: 'main',
      commitSha: importedSha,
      bundle: imported.artifact,
    });
  });

  it('rejects an unknown branch before requesting or storing an archive', async () => {
    const harness = createHarness();

    await expect(
      harness.provider.importSource({
        installationId: 'installation-one',
        repository: 'acme/private-one',
        branch: 'missing',
      }),
    ).rejects.toThrow('Branch is not available to this installation');
    expect(harness.archiveCalls).toEqual([]);
    expect(harness.storedInputs).toEqual([]);
  });

  it('keeps installation tokens out of successes, storage metadata, keys, and safe errors', async () => {
    const secret = 'ghs_installation_one_secret';
    const harness = createHarness();
    const listed = await harness.provider.listRepositories('installation-one');
    const imported = await harness.provider.importSource({
      installationId: 'installation-one',
      repository: 'acme/private-one',
      branch: 'main',
    });
    const valuesOutsideGitHubApi = JSON.stringify({
      listed,
      imported,
      stored: harness.storedInputs.map(({ body: _body, ...metadata }) => metadata),
    });

    expect(valuesOutsideGitHubApi).not.toContain(secret);
    expect(harness.repositoryTokens).toContain(secret);
    expect(harness.archiveCalls[0]?.token).toBe(secret);

    harness.dependencies.api.listRepositories = async (token) => {
      throw new Error(`raw GitHub response containing ${token} and archive bytes`);
    };
    const failure = await harness.provider
      .listRepositories('installation-one')
      .catch((error) => error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe('Unable to list GitHub repositories');
    expect((failure as Error).message).not.toContain(secret);
    expect((failure as Error).message).not.toContain('raw GitHub response');
  });
});
