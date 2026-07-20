import { describe, expect, it } from 'vitest';

import {
  GitHubSourceProviderError,
  createGitHubSourceProvider,
  sha256ArchiveBytes,
  type GitHubSourceApi,
  type InstallationTokenProvider,
  type SourceObjectStore,
} from '../src/index.js';

const installationId = 42;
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

function createHarness(overrides: Partial<GitHubSourceApi> = {}) {
  const apiCalls: Array<{ method: string; token: string; value?: unknown }> = [];
  const storeCalls: Array<Record<string, unknown>> = [];
  const tokenProvider: InstallationTokenProvider = {
    async mintInstallationToken(requestedInstallationId) {
      expect(requestedInstallationId).toBe(installationId);
      return token;
    },
  };
  const api: GitHubSourceApi = {
    async listRepositories(receivedToken, requestedInstallationId) {
      apiCalls.push({
        method: 'listRepositories',
        token: receivedToken,
        value: requestedInstallationId,
      });
      return [
        { fullName: repository, defaultBranch: 'main' },
        { fullName: 'jayesh/another-repository', defaultBranch: 'main' },
      ];
    },
    async listBranches(receivedToken, requestedRepository) {
      apiCalls.push({ method: 'listBranches', token: receivedToken, value: requestedRepository });
      return [
        { name: branch, commitSha: listedSha },
        { name: 'main', commitSha: 'c'.repeat(40) },
      ];
    },
    async resolveBranch(receivedToken, requestedRepository, requestedBranch) {
      apiCalls.push({
        method: 'resolveBranch',
        token: receivedToken,
        value: [requestedRepository, requestedBranch],
      });
      return { commitSha: resolvedSha };
    },
    async fetchArchive(receivedToken, requestedRepository, commitSha) {
      apiCalls.push({
        method: 'fetchArchive',
        token: receivedToken,
        value: [requestedRepository, commitSha],
      });
      return stream('immutable-', 'archive-bytes');
    },
    ...overrides,
  };
  const store: SourceObjectStore = {
    async putImmutable(input) {
      storeCalls.push(input as unknown as Record<string, unknown>);
      const bytes = new Uint8Array(input.sizeBytes);
      let offset = 0;
      for (const chunk of input.chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      expect(sha256ArchiveBytes(bytes)).toBe(input.sha256);
      return { bucket: 'specproof-source', artifactId: `source-${input.sha256.slice(0, 12)}` };
    },
  };
  return {
    provider: createGitHubSourceProvider({ tokenProvider, api, store }),
    apiCalls,
    storeCalls,
  };
}

describe('live GitHub source provider', () => {
  it('lists only repositories returned for the requested installation', async () => {
    const { provider, apiCalls } = createHarness();

    await expect(provider.listRepositories({ installationId })).resolves.toEqual([
      { fullName: repository, defaultBranch: 'main' },
      { fullName: 'jayesh/another-repository', defaultBranch: 'main' },
    ]);
    expect(apiCalls).toEqual([{ method: 'listRepositories', token, value: installationId }]);
  });

  it('lists branches only for an installation-scoped repository with full commit SHAs', async () => {
    const { provider } = createHarness();

    await expect(provider.listBranches({ installationId, repository })).resolves.toEqual([
      { name: branch, commitSha: listedSha },
      { name: 'main', commitSha: 'c'.repeat(40) },
    ]);
    await expect(
      provider.listBranches({ installationId, repository: 'attacker/not-installed' }),
    ).rejects.toMatchObject({ code: 'repository_not_available' });
  });

  it('rejects malformed branch SHAs returned by the GitHub API', async () => {
    const { provider } = createHarness({
      async listBranches() {
        return [{ name: branch, commitSha: 'main' }];
      },
    });

    await expect(provider.listBranches({ installationId, repository })).rejects.toMatchObject({
      code: 'invalid_provider_response',
    });
  });

  it('re-resolves the branch, fetches by immutable SHA, hashes streamed bytes, and stores by digest', async () => {
    const { provider, apiCalls, storeCalls } = createHarness();
    const bytes = new TextEncoder().encode('immutable-archive-bytes');
    const digest = sha256ArchiveBytes(bytes);

    const imported = await provider.importRepository({ installationId, repository, branch });

    expect(apiCalls.map((call) => call.method)).toEqual([
      'listRepositories',
      'listBranches',
      'resolveBranch',
      'fetchArchive',
    ]);
    expect(apiCalls.at(-1)?.value).toEqual([repository, resolvedSha]);
    expect(storeCalls).toHaveLength(1);
    expect(storeCalls[0]).toMatchObject({
      key: `sources/sha256/${digest}.zip`,
      sha256: digest,
      sizeBytes: bytes.byteLength,
      mediaType: 'application/zip',
    });
    expect(imported).toEqual({
      kind: 'github',
      repository,
      branch,
      commitSha: resolvedSha,
      bundle: {
        artifactId: `source-${digest.slice(0, 12)}`,
        kind: 'source',
        bucket: 'specproof-source',
        key: `sources/sha256/${digest}.zip`,
        sha256: digest,
        sizeBytes: bytes.byteLength,
        mediaType: 'application/zip',
      },
    });
  });

  it('rejects a branch that was not returned for the installation before resolving or fetching', async () => {
    const { provider, apiCalls, storeCalls } = createHarness();

    await expect(
      provider.importRepository({ installationId, repository, branch: 'missing' }),
    ).rejects.toMatchObject({ code: 'branch_not_available' });
    expect(apiCalls.map((call) => call.method)).toEqual(['listRepositories', 'listBranches']);
    expect(storeCalls).toEqual([]);
  });

  it('does not expose installation tokens in successful results or object-store inputs', async () => {
    const { provider, storeCalls } = createHarness();

    const imported = await provider.importRepository({ installationId, repository, branch });

    expect(JSON.stringify(imported)).not.toContain(token);
    expect(JSON.stringify(storeCalls)).not.toContain(token);
  });

  it('redacts tokens and raw provider responses from errors', async () => {
    const { provider } = createHarness({
      async fetchArchive() {
        throw new Error(`provider said 500; token=${token}; raw={private}`);
      },
    });

    let failure: unknown;
    try {
      await provider.importRepository({ installationId, repository, branch });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(GitHubSourceProviderError);
    expect(failure).toMatchObject({ code: 'provider_unavailable' });
    expect(String(failure)).not.toContain(token);
    expect(String(failure)).not.toContain('private');
  });
});
