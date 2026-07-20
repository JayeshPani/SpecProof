import { createHash } from 'node:crypto';

import type {
  ArtifactReference,
  RequirementDefinition,
  RequirementResult,
} from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import {
  REPORT_SIGNATURE_ALGORITHM,
  buildReportArtifacts,
  canonicalizeEvidenceManifest,
  verifyEvidenceArtifacts,
  type EvidenceSigner,
  type ImmutableReportStore,
  type PdfRenderer,
  type ReportArtifactPipelineInput,
  type SignedEvidenceEnvelope,
} from '../src/index.js';

const sha256 = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');

const requirements: RequirementDefinition[] = ['REQ-01', 'REQ-02'].map((id) => ({
  id,
  statement: id === 'REQ-01' ? 'Reset links are single-use' : 'Old links are invalidated',
  origin: 'explicit',
  decision: 'accepted',
  confirmed: true,
  inScope: true,
  optional: false,
}));

const evidenceArtifact = (id: string): ArtifactReference => ({
  artifactId: id,
  kind: 'evidence',
  bucket: 'evidence-bucket',
  key: `evidence/${id}.json`,
  sha256: 'e'.repeat(64),
  sizeBytes: 100,
  mediaType: 'application/json',
});

const result = (requirementId: string, status: RequirementResult['status']): RequirementResult => ({
  requirementId,
  status,
  summary: `${requirementId} ${status}`,
  evidence:
    status === 'verified'
      ? [
          {
            id: `evidence-${requirementId}`,
            kind: 'generated_test',
            artifact: evidenceArtifact(`evidence-${requirementId}`),
            summary: 'Executed acceptance evidence',
            executed: true,
          },
        ]
      : [],
});

const pipelineInput = (
  results: readonly RequirementResult[] = [
    result('REQ-01', 'verified'),
    result('REQ-02', 'verified'),
  ],
): ReportArtifactPipelineInput => ({
  report: {
    id: 'report-1',
    projectId: 'project-1',
    runId: 'run-1',
    version: 3,
    createdAt: '2026-07-17T12:00:00.000Z',
    createdByUserId: 'user-1',
    provenanceId: 'provenance-1',
    supersedesReportId: 'report-0',
    requirements,
    results,
    regressionsPassed: true,
  },
  evidence: {
    sourceSnapshot: {
      id: 'snapshot-1',
      kind: 'github',
      digest: '1'.repeat(64),
      pinnedRevision: '2'.repeat(40),
    },
    commands: [
      { command: 'pnpm test -- --runInBand', exitCode: 0 },
      { command: 'pnpm vitest run generated', exitCode: 0 },
    ],
    hashes: {
      source: '1'.repeat(64),
      tests: '3'.repeat(64),
      patch: '4'.repeat(64),
    },
    runnerImageDigest: `sha256:${'5'.repeat(64)}`,
    versions: {
      tools: { node: '24.1.0', pnpm: '10.12.0' },
      models: { evidence: 'gpt-5.6-sol-2026-07-01' },
      prompts: { evidence: 'evidence-v7' },
    },
  },
});

class MemorySigner implements EvidenceSigner {
  readonly signCalls: Array<{ algorithm: string; digestSha256: string }> = [];
  failSigning = false;
  verificationResult = true;

  async sign(input: {
    readonly algorithm: typeof REPORT_SIGNATURE_ALGORITHM;
    readonly digestSha256: string;
  }) {
    this.signCalls.push(input);
    if (this.failSigning) throw new Error('kms secret detail');
    return {
      keyId: 'kms-key-1',
      algorithm: REPORT_SIGNATURE_ALGORITHM,
      signatureBase64: Buffer.from(`kms-key-1:${input.digestSha256}`).toString('base64'),
    } as const;
  }

  async verify(input: {
    readonly keyId: string;
    readonly algorithm: typeof REPORT_SIGNATURE_ALGORITHM;
    readonly digestSha256: string;
    readonly signatureBase64: string;
  }) {
    return (
      this.verificationResult &&
      input.keyId === 'kms-key-1' &&
      input.algorithm === REPORT_SIGNATURE_ALGORITHM &&
      input.signatureBase64 === Buffer.from(`kms-key-1:${input.digestSha256}`).toString('base64')
    );
  }
}

class MemoryStore implements ImmutableReportStore {
  readonly writes: Array<{
    key: string;
    sha256: string;
    noOverwrite: true;
    mediaType: string;
    bytes: Uint8Array;
  }> = [];
  readonly reads: Array<{ key: string; maxBytes: number }> = [];
  private readonly keys = new Set<string>();
  private readonly objects = new Map<string, Uint8Array>();
  corruptReadKind: ArtifactReference['kind'] | null = null;

  async putImmutable(input: {
    readonly artifactId: string;
    readonly kind: 'report_html' | 'report_pdf' | 'report_json';
    readonly key: string;
    readonly bytes: Uint8Array;
    readonly sha256: string;
    readonly mediaType: string;
    readonly noOverwrite: true;
  }) {
    if (this.keys.has(input.key)) throw new Error('overwrite refused');
    this.keys.add(input.key);
    this.objects.set(input.key, new Uint8Array(input.bytes));
    this.writes.push({
      key: input.key,
      sha256: input.sha256,
      noOverwrite: input.noOverwrite,
      mediaType: input.mediaType,
      bytes: input.bytes,
    });
    return {
      artifactId: input.artifactId,
      kind: input.kind,
      bucket: 'immutable-report-bucket',
      key: input.key,
      sha256: input.sha256,
      sizeBytes: input.bytes.byteLength,
      mediaType: input.mediaType,
    };
  }

  async readImmutable(input: { readonly reference: ArtifactReference; readonly maxBytes: number }) {
    this.reads.push({ key: input.reference.key, maxBytes: input.maxBytes });
    const stored = this.objects.get(input.reference.key);
    if (!stored || stored.byteLength > input.maxBytes) throw new Error('bounded read refused');
    const result = new Uint8Array(stored);
    if (this.corruptReadKind === input.reference.kind && result.byteLength > 0) {
      result[result.byteLength - 1] = (result[result.byteLength - 1] ?? 0) ^ 0xff;
    }
    return result;
  }
}

const pdfBytes = new TextEncoder().encode('%PDF-1.7\nfixture-pdf');

const ports = (pdf: Uint8Array = pdfBytes) => {
  const requests: unknown[] = [];
  const renderer: PdfRenderer = {
    async render(request) {
      requests.push(request);
      return pdf;
    },
  };
  const signer = new MemorySigner();
  const store = new MemoryStore();
  return { renderer, signer, store, requests };
};

describe('immutable report artifact pipeline', () => {
  it('renders deterministic HTML with locked Chromium inputs and returns a verified report', async () => {
    const dependencies = ports();

    const output = await buildReportArtifacts(pipelineInput(), dependencies);

    expect(dependencies.requests).toEqual([
      {
        html: output.bundle.html,
        format: 'A4',
        margins: { top: '16mm', right: '14mm', bottom: '16mm', left: '14mm' },
        printBackground: true,
        network: 'disabled',
        fonts: 'local-only',
        locale: 'en-US',
        timezone: 'UTC',
        reducedMotion: true,
      },
    ]);
    expect(output.bundle.report.kind).toBe('verified');
    expect(output.pdf).toEqual(pdfBytes);
    expect(output.artifactsVerified).toBe(true);
  });

  it.each([new Uint8Array(), new TextEncoder().encode('not a PDF')])(
    'rejects an empty or malformed renderer result',
    async (malformedPdf) => {
      await expect(
        buildReportArtifacts(pipelineInput(), ports(malformedPdf)),
      ).rejects.toMatchObject({ code: 'invalid_pdf' });
    },
  );

  it('canonicalizes nested evidence with stable key ordering', () => {
    const left = canonicalizeEvidenceManifest({
      z: 1,
      nested: { beta: 2, alpha: 1 },
      list: [{ y: true, x: false }],
    });
    const right = canonicalizeEvidenceManifest({
      list: [{ x: false, y: true }],
      nested: { alpha: 1, beta: 2 },
      z: 1,
    });

    expect(left).toBe(right);
    expect(left).toBe('{"list":[{"x":false,"y":true}],"nested":{"alpha":1,"beta":2},"z":1}');
  });

  it('keeps integer-like and non-ASCII keys in plain code-point order', () => {
    expect(
      canonicalizeEvidenceManifest({
        ä: 'after-ascii',
        '2': 'second-lexically',
        z: 'before-non-ascii',
        '10': 'first-lexically',
      }),
    ).toBe(
      '{"10":"first-lexically","2":"second-lexically","z":"before-non-ascii","ä":"after-ascii"}',
    );
  });

  it('binds complete provenance plus HTML and PDF digests into the signed manifest', async () => {
    const dependencies = ports();
    const input = pipelineInput();

    const output = await buildReportArtifacts(input, dependencies);

    expect(output.envelope.manifest).toMatchObject({
      schemaVersion: 1,
      report: { id: 'report-1', version: 3, kind: 'verified' },
      sourceSnapshot: input.evidence.sourceSnapshot,
      requirementResults: input.report.results,
      coverage: { percentage: 100, verified: 2, totalInScope: 2 },
      regressionsPassed: true,
      commands: input.evidence.commands,
      hashes: input.evidence.hashes,
      runnerImageDigest: input.evidence.runnerImageDigest,
      versions: input.evidence.versions,
      htmlDigest: sha256(output.bundle.html),
      pdfDigest: sha256(pdfBytes),
    });
    expect(output.envelope.signature).toEqual({
      algorithm: REPORT_SIGNATURE_ALGORITHM,
      keyId: 'kms-key-1',
      signature: expect.any(String),
      canonicalJsonDigest: sha256(output.canonicalManifestJson),
      pdfDigest: sha256(pdfBytes),
    });
    expect(dependencies.signer.signCalls).toEqual([
      {
        algorithm: REPORT_SIGNATURE_ALGORITHM,
        digestSha256: sha256(output.canonicalManifestJson),
      },
    ]);
  });

  it('does not write or return a signed envelope when signing fails', async () => {
    const dependencies = ports();
    dependencies.signer.failSigning = true;

    await expect(buildReportArtifacts(pipelineInput(), dependencies)).rejects.toMatchObject({
      code: 'signing_failed',
      message: 'Report evidence signing failed',
    });
    expect(dependencies.store.writes).toHaveLength(0);
  });

  it('rejects malformed evidence before rendering, signing, or storing', async () => {
    const dependencies = ports();
    const valid = pipelineInput();
    const malformed = {
      ...valid,
      evidence: {
        ...valid.evidence,
        sourceSnapshot: {
          ...valid.evidence.sourceSnapshot,
          id: '',
          kind: 'unsupported',
          pinnedRevision: '',
        },
        versions: { tools: {}, models: {}, prompts: {} },
      },
    } as unknown as ReportArtifactPipelineInput;

    await expect(buildReportArtifacts(malformed, dependencies)).rejects.toMatchObject({
      code: 'invalid_input',
      message: 'Report evidence input is invalid',
    });
    expect(dependencies.requests).toHaveLength(0);
    expect(dependencies.signer.signCalls).toHaveLength(0);
    expect(dependencies.store.writes).toHaveLength(0);
  });

  it('verifies a newly issued signature before writing immutable artifacts', async () => {
    const dependencies = ports();
    dependencies.signer.verificationResult = false;

    await expect(buildReportArtifacts(pipelineInput(), dependencies)).rejects.toMatchObject({
      code: 'signature_verification_failed',
    });
    expect(dependencies.store.writes).toHaveLength(0);
  });

  it('preserves partial eligibility in the artifact pipeline', async () => {
    const dependencies = ports();
    const output = await buildReportArtifacts(
      pipelineInput([result('REQ-01', 'verified'), result('REQ-02', 'inconclusive')]),
      dependencies,
    );

    expect(output.bundle.report.kind).toBe('partial');
    expect(output.envelope.manifest.report.kind).toBe('partial');
    expect(output.envelope.manifest.coverage.percentage).toBe(50);
  });

  it('derives valid artifact IDs for reports at the maximum identifier length', async () => {
    const dependencies = ports();
    const valid = pipelineInput();
    const output = await buildReportArtifacts(
      { ...valid, report: { ...valid.report, id: 'r'.repeat(200) } },
      dependencies,
    );

    expect(output.bundle.report.html.artifactId.length).toBeLessThanOrEqual(200);
    expect(output.bundle.report.pdf.artifactId.length).toBeLessThanOrEqual(200);
    expect(output.bundle.report.signedJson.artifactId.length).toBeLessThanOrEqual(200);
  });

  it('uses immutable content-addressed keys and refuses overwrite', async () => {
    const dependencies = ports();
    const output = await buildReportArtifacts(pipelineInput(), dependencies);

    expect(dependencies.store.writes).toHaveLength(3);
    expect(dependencies.store.writes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: `reports/sha256/${sha256(output.bundle.html)}/report.html`,
          noOverwrite: true,
        }),
        expect.objectContaining({
          key: `reports/sha256/${sha256(pdfBytes)}/report.pdf`,
          noOverwrite: true,
        }),
        expect.objectContaining({
          key: `reports/sha256/${sha256(output.signedEvidenceJson)}/evidence.json`,
          noOverwrite: true,
        }),
      ]),
    );
    expect(output.bundle.report.html).toMatchObject({
      key: `reports/sha256/${sha256(output.bundle.html)}/report.html`,
      sha256: sha256(output.bundle.html),
    });
    expect(output.bundle.report.pdf).toMatchObject({
      key: `reports/sha256/${sha256(pdfBytes)}/report.pdf`,
      sha256: sha256(pdfBytes),
    });
    expect(output.bundle.report.signedJson).toMatchObject({
      key: `reports/sha256/${sha256(output.signedEvidenceJson)}/evidence.json`,
      sha256: sha256(output.signedEvidenceJson),
    });
    await expect(buildReportArtifacts(pipelineInput(), dependencies)).rejects.toMatchObject({
      code: 'storage_failed',
    });
  });

  it('independently verifies the signed evidence before returning artifacts', async () => {
    const dependencies = ports();
    const output = await buildReportArtifacts(pipelineInput(), dependencies);

    await expect(
      verifyEvidenceArtifacts(
        {
          html: output.bundle.html,
          pdf: output.pdf,
          signedJson: output.signedEvidenceJson,
        },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: true, envelope: output.envelope });
  });

  it('re-reads all three persisted artifacts before returning success', async () => {
    const dependencies = ports();

    await buildReportArtifacts(pipelineInput(), dependencies);

    expect(dependencies.store.reads.map((read) => read.key)).toEqual(
      dependencies.store.writes.map((write) => write.key),
    );
    expect(dependencies.store.reads.every((read) => read.maxBytes > 0)).toBe(true);
  });

  it('rejects a persisted artifact that differs from the bytes supplied to the store', async () => {
    const dependencies = ports();
    dependencies.store.corruptReadKind = 'report_pdf';

    await expect(buildReportArtifacts(pipelineInput(), dependencies)).rejects.toMatchObject({
      code: 'storage_integrity_failed',
    });
  });

  it('rejects structurally malformed evidence even when its digest and signature agree', async () => {
    const dependencies = ports();
    const output = await buildReportArtifacts(pipelineInput(), dependencies);
    const malformed = JSON.parse(output.signedEvidenceJson) as {
      manifest: { coverage: Record<string, unknown> };
      signature: { canonicalJsonDigest: string; signature: string };
    };
    malformed.manifest.coverage.percentage = '100';
    const canonicalManifest = canonicalizeEvidenceManifest(malformed.manifest);
    malformed.signature.canonicalJsonDigest = sha256(canonicalManifest);
    malformed.signature.signature = Buffer.from(
      `kms-key-1:${malformed.signature.canonicalJsonDigest}`,
    ).toString('base64');

    await expect(
      verifyEvidenceArtifacts(
        {
          html: output.bundle.html,
          pdf: output.pdf,
          signedJson: JSON.stringify(malformed),
        },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'invalid_json' });
  });

  it.each([
    {
      name: 'duplicate requirement IDs',
      mutate: (manifest: Record<string, any>) => {
        manifest.requirementResults[1].requirementId = manifest.requirementResults[0].requirementId;
      },
    },
    {
      name: 'an out-of-scope result in the confirmed result set',
      mutate: (manifest: Record<string, any>) => {
        manifest.requirementResults[1] = {
          ...manifest.requirementResults[1],
          status: 'out_of_scope',
          evidence: [],
        };
        manifest.coverage = {
          totalInScope: 2,
          verified: 1,
          uncovered: 1,
          percentage: 50,
          isFullyCovered: false,
        };
        manifest.report.kind = 'partial';
      },
    },
    {
      name: 'an empty report ID',
      mutate: (manifest: Record<string, any>) => {
        manifest.report.id = '';
      },
    },
    {
      name: 'a non-positive report version',
      mutate: (manifest: Record<string, any>) => {
        manifest.report.version = 0;
      },
    },
    {
      name: 'an invalid report timestamp',
      mutate: (manifest: Record<string, any>) => {
        manifest.report.createdAt = 'not-a-date';
      },
    },
    {
      name: 'a source hash that differs from the snapshot digest',
      mutate: (manifest: Record<string, any>) => {
        manifest.hashes.source = '9'.repeat(64);
      },
    },
    {
      name: 'a partial kind for fully covered green evidence',
      mutate: (manifest: Record<string, any>) => {
        manifest.report.kind = 'partial';
      },
    },
    {
      name: 'an empty exact-command list',
      mutate: (manifest: Record<string, any>) => {
        manifest.commands = [];
      },
    },
  ])('rejects correctly signed evidence with $name', async ({ mutate }) => {
    const dependencies = ports();
    const output = await buildReportArtifacts(pipelineInput(), dependencies);
    const malformed = JSON.parse(output.signedEvidenceJson) as {
      manifest: Record<string, any>;
      signature: { canonicalJsonDigest: string; signature: string };
    };
    mutate(malformed.manifest);
    malformed.signature.canonicalJsonDigest = sha256(
      canonicalizeEvidenceManifest(malformed.manifest),
    );
    malformed.signature.signature = Buffer.from(
      `kms-key-1:${malformed.signature.canonicalJsonDigest}`,
    ).toString('base64');

    await expect(
      verifyEvidenceArtifacts(
        {
          html: output.bundle.html,
          pdf: output.pdf,
          signedJson: JSON.stringify(malformed),
        },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'invalid_json' });
  });

  it.each([
    { html: null, pdf: pdfBytes },
    { html: '<!doctype html>', pdf: null },
    { html: '<!doctype html>', pdf: 'not-bytes' },
  ])('returns a safe result for malformed runtime artifact input %#', async (malformed) => {
    const dependencies = ports();
    const output = await buildReportArtifacts(pipelineInput(), dependencies);

    await expect(
      verifyEvidenceArtifacts(
        {
          ...malformed,
          signedJson: output.signedEvidenceJson,
        },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'invalid_artifact_input' });
  });

  it('rejects tampered HTML, PDF, JSON, signature, or signature metadata safely', async () => {
    const dependencies = ports();
    const output = await buildReportArtifacts(pipelineInput(), dependencies);
    const base = {
      html: output.bundle.html,
      pdf: output.pdf,
      signedJson: output.signedEvidenceJson,
    };
    const tamperedManifest: SignedEvidenceEnvelope = {
      ...output.envelope,
      manifest: {
        ...output.envelope.manifest,
        report: { ...output.envelope.manifest.report, id: 'substituted-report' },
      },
    };
    const tamperedSignature: SignedEvidenceEnvelope = {
      ...output.envelope,
      signature: {
        ...output.envelope.signature,
        signature: Buffer.from('wrong').toString('base64'),
      },
    };
    const tamperedMetadata: SignedEvidenceEnvelope = {
      ...output.envelope,
      signature: { ...output.envelope.signature, pdfDigest: 'f'.repeat(64) },
    };

    await expect(
      verifyEvidenceArtifacts(
        { ...base, html: `${base.html}<!-- tampered -->` },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'html_digest_mismatch' });
    await expect(
      verifyEvidenceArtifacts(
        { ...base, pdf: new TextEncoder().encode('%PDF-1.7\ntampered') },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'pdf_digest_mismatch' });
    await expect(
      verifyEvidenceArtifacts(
        { ...base, signedJson: JSON.stringify(tamperedManifest) },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'canonical_digest_mismatch' });
    await expect(
      verifyEvidenceArtifacts(
        { ...base, signedJson: JSON.stringify(tamperedSignature) },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'signature_invalid' });
    await expect(
      verifyEvidenceArtifacts(
        { ...base, signedJson: JSON.stringify(tamperedMetadata) },
        dependencies.signer,
      ),
    ).resolves.toEqual({ verified: false, reason: 'signature_metadata_mismatch' });
    await expect(
      verifyEvidenceArtifacts({ ...base, signedJson: '{broken' }, dependencies.signer),
    ).resolves.toEqual({ verified: false, reason: 'invalid_json' });
  });
});
