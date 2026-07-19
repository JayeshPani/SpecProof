import { describe, expect, it } from 'vitest';

const hash = 'a'.repeat(64);
const commit = 'b'.repeat(40);
const now = '2026-07-19T10:00:00.000Z';
const later = '2026-07-19T10:01:00.000Z';

type RuntimeContracts = typeof import('../src/index.js') & Record<string, unknown>;

async function contracts(): Promise<RuntimeContracts> {
  return (await import('../src/index.js')) as RuntimeContracts;
}

function schema(module: RuntimeContracts, name: string) {
  const candidate = module[name];
  expect(candidate, `missing exported schema ${name}`).toBeDefined();
  return candidate as {
    parse(value: unknown): unknown;
    safeParse(value: unknown): { success: boolean };
  };
}

function artifact() {
  return {
    artifactId: 'artifact-1',
    kind: 'source',
    bucket: 'specproof-artifacts',
    key: 'runs/run-1/source.zip',
    sha256: hash,
    sizeBytes: 128,
    mediaType: 'application/zip',
  };
}

describe('live runtime contracts', () => {
  it('exports strict runtime and environment enums', async () => {
    const module = await contracts();
    const runtimeMode = schema(module, 'RuntimeModeSchema');
    const environmentName = schema(module, 'EnvironmentNameSchema');

    expect(runtimeMode.parse('fixture')).toBe('fixture');
    expect(runtimeMode.parse('live')).toBe('live');
    expect(runtimeMode.safeParse('mock').success).toBe(false);
    expect(environmentName.parse('production')).toBe('production');
    expect(environmentName.safeParse('prod').success).toBe(false);
  });

  it('validates GitHub installation callbacks and exact repository permissions', async () => {
    const module = await contracts();
    const callback = schema(module, 'GitHubInstallationCallbackSchema');
    const permissions = schema(module, 'GitHubRepositoryPermissionSnapshotSchema');

    expect(
      callback.safeParse({
        state: 'signed-state',
        installationId: '12345',
        setupAction: 'install',
      }).success,
    ).toBe(true);
    expect(
      callback.safeParse({
        state: 'signed-state',
        installationId: '12345',
        setupAction: 'install',
        accessToken: 'must-never-cross-the-boundary',
      }).success,
    ).toBe(false);

    const snapshot = {
      repositoryId: '98765',
      repository: 'specproof/example',
      defaultBranch: 'main',
      private: true,
      permissions: { admin: false, maintain: false, push: true, triage: true, pull: true },
      capturedAt: now,
    };
    expect(permissions.safeParse(snapshot).success).toBe(true);
    expect(
      permissions.safeParse({
        ...snapshot,
        permissions: { ...snapshot.permissions, secrets: true },
      }).success,
    ).toBe(false);
  });

  it('validates multipart ZIP initiation and completion without credentials', async () => {
    const module = await contracts();
    const initiation = schema(module, 'MultipartZipUploadInitiationSchema');
    const completion = schema(module, 'MultipartZipUploadCompletionSchema');

    const initiated = {
      uploadSessionId: 'upload-1',
      projectId: 'project-1',
      fileName: 'source.zip',
      contentType: 'application/zip',
      expectedSizeBytes: 1024,
      bucket: 'specproof-uploads',
      key: 'projects/project-1/uploads/upload-1.zip',
      uploadId: 's3-upload-1',
      expiresAt: later,
      parts: [
        {
          partNumber: 1,
          uploadUrl: 'https://uploads.example.test/part/1',
          expiresAt: later,
        },
      ],
    };
    expect(initiation.safeParse(initiated).success).toBe(true);
    expect(
      initiation.safeParse({
        ...initiated,
        parts: [...initiated.parts, { ...initiated.parts[0] }],
      }).success,
    ).toBe(false);

    const completed = {
      uploadSessionId: 'upload-1',
      parts: [{ partNumber: 1, etag: 'etag-1' }],
      sha256: hash,
      sizeBytes: 1024,
      completedAt: later,
    };
    expect(completion.safeParse(completed).success).toBe(true);
    expect(completion.safeParse({ ...completed, sizeBytes: -1 }).success).toBe(false);
  });

  it('validates strict multipart upload parts', async () => {
    const multipartPart = schema(await contracts(), 'MultipartUploadPartSchema');
    const part = {
      partNumber: 1,
      uploadUrl: 'https://uploads.example.test/part/1',
      expiresAt: later,
    };

    expect(multipartPart.safeParse(part).success).toBe(true);
    expect(multipartPart.safeParse({ ...part, partNumber: 0 }).success).toBe(false);
    expect(multipartPart.safeParse({ ...part, uploadUrl: 'not-a-url' }).success).toBe(false);
    expect(multipartPart.safeParse({ ...part, credentials: 'must-not-cross' }).success).toBe(false);
  });

  it('validates strict completed multipart upload parts', async () => {
    const completedPart = schema(await contracts(), 'CompletedMultipartUploadPartSchema');
    const part = { partNumber: 10_000, etag: 'etag-10000' };

    expect(completedPart.safeParse(part).success).toBe(true);
    expect(completedPart.safeParse({ ...part, partNumber: 10_001 }).success).toBe(false);
    expect(completedPart.safeParse({ ...part, etag: '   ' }).success).toBe(false);
    expect(completedPart.safeParse({ ...part, checksum: hash }).success).toBe(false);
  });

  it('returns an immutable source import result', async () => {
    const module = await contracts();
    const sourceImport = schema(module, 'SourceImportResultSchema');
    const result = {
      projectId: 'project-1',
      sourceConnectionId: 'connection-1',
      sourceSnapshotId: 'snapshot-1',
      kind: 'github',
      source: artifact(),
      contentDigest: hash,
      importedAt: now,
    };

    expect(sourceImport.safeParse(result).success).toBe(true);
    expect(sourceImport.safeParse({ ...result, mutableCheckoutPath: '/tmp/repo' }).success).toBe(
      false,
    );
  });

  it('keeps infrastructure failures distinct from deterministic requirement outcomes', async () => {
    const module = await contracts();
    const phaseInput = schema(module, 'PhaseInputEnvelopeSchema');
    const phaseOutput = schema(module, 'PhaseOutputEnvelopeSchema');

    const input = {
      schemaVersion: 1,
      runId: 'run-1',
      phase: 'execute-tests',
      correlationId: 'correlation-1',
      status: 'queued',
      safeMessage: 'The phase is queued.',
      immutableArtifacts: [artifact()],
      inputDigest: hash,
      createdAt: now,
    };
    expect(phaseInput.safeParse(input).success).toBe(true);
    expect(phaseInput.safeParse({ ...input, schemaVersion: 2 }).success).toBe(false);

    const succeeded = {
      schemaVersion: 1,
      runId: 'run-1',
      phase: 'execute-tests',
      correlationId: 'correlation-1',
      status: 'succeeded',
      safeMessage: 'The phase completed.',
      immutableArtifacts: [artifact()],
      inputDigest: hash,
      outputDigest: hash,
      startedAt: now,
      completedAt: later,
      applicationOutcome: {
        requirementId: 'requirement-1',
        status: 'unmet',
        deterministic: true,
        safeMessage: 'The required behavior was not observed.',
      },
    };
    expect(phaseOutput.safeParse(succeeded).success).toBe(true);
    expect(
      phaseOutput.safeParse({
        ...succeeded,
        status: 'infrastructure_failed',
        applicationOutcome: succeeded.applicationOutcome,
      }).success,
    ).toBe(false);
    expect(
      phaseOutput.safeParse({
        ...succeeded,
        applicationOutcome: { ...succeeded.applicationOutcome, status: 'failed' },
      }).success,
    ).toBe(false);
  });

  it('validates KMS report signatures and complete GitHub publication results', async () => {
    const module = await contracts();
    const signature = schema(module, 'KmsReportSignatureMetadataSchema');
    const publication = schema(module, 'GitHubPublicationResultSchema');

    const kms = {
      algorithm: 'RSASSA_PSS_SHA_256',
      keyId: 'arn:aws:kms:us-east-1:123456789012:key/key-1',
      signature: 'c2lnbmF0dXJl',
      canonicalJsonDigest: hash,
      pdfDigest: hash,
    };
    expect(signature.safeParse(kms).success).toBe(true);
    expect(signature.safeParse({ ...kms, canonicalJsonDigest: 'short' }).success).toBe(false);
    expect(signature.safeParse({ ...kms, signature: 'abcde==' }).success).toBe(false);
    expect(signature.safeParse({ ...kms, signature: 'A' }).success).toBe(false);

    const published = {
      repository: 'specproof/example',
      branch: 'specproof/verify-reset',
      baseSha: commit,
      commitSha: commit,
      pullRequestNumber: 42,
      pullRequestUrl: 'https://github.com/specproof/example/pull/42',
      reused: false,
    };
    expect(publication.safeParse(published).success).toBe(true);
    expect(publication.safeParse({ ...published, pullRequestNumber: 0 }).success).toBe(false);
  });
});
