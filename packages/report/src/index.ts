import { createHash } from 'node:crypto';

import {
  ArtifactReferenceSchema,
  CoverageSummarySchema,
  ReportSchema,
  RequirementResultSchema,
  calculateCoverage,
  type ArtifactReference,
  type Report,
  type RequirementDefinition,
  type RequirementResult,
} from '@specproof/contracts';

export interface ReportBuildInput {
  readonly id: string;
  readonly projectId: string;
  readonly runId: string;
  readonly version: number;
  readonly createdAt: string;
  readonly createdByUserId: string;
  readonly provenanceId: string;
  readonly supersedesReportId?: string;
  readonly requirements: readonly RequirementDefinition[];
  readonly results: readonly RequirementResult[];
  readonly regressionsPassed: boolean;
  readonly artifacts: {
    readonly html: ArtifactReference;
    readonly pdf: ArtifactReference;
    readonly signedJson: ArtifactReference;
  };
}

export interface ReportBundle {
  readonly report: Report;
  readonly html: string;
  readonly canonicalJson: string;
  readonly canonicalJsonSha256: string;
}

function compareCodePoints(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function stableStringify(value: unknown, ancestors = new Set<object>()): string {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    if (ancestors.has(value)) throw new Error('Canonical JSON cannot contain cycles');
    const nextAncestors = new Set(ancestors).add(value);
    return `[${value.map((nested) => stableStringify(nested, nextAncestors)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    if (ancestors.has(value)) throw new Error('Canonical JSON cannot contain cycles');
    const prototype = Object.getPrototypeOf(value) as unknown;
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error('Canonical JSON accepts only plain objects');
    }
    if (Reflect.ownKeys(value).some((key) => typeof key === 'symbol')) {
      throw new Error('Canonical JSON cannot contain symbol keys');
    }
    const nextAncestors = new Set(ancestors).add(value);
    return `{${Object.entries(value)
      .sort(([left], [right]) => compareCodePoints(left, right))
      .map(([key, nested]) => `${JSON.stringify(key)}:${stableStringify(nested, nextAncestors)}`)
      .join(',')}}`;
  }
  throw new Error('Canonical JSON contains an unsupported value');
}
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const sha256Bytes = (value: Uint8Array) => createHash('sha256').update(value).digest('hex');
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] ?? character;
  });

function requireArtifactKind(reference: ArtifactReference, expected: ArtifactReference['kind']) {
  if (reference.kind !== expected) {
    throw new Error(`Expected ${expected} artifact, received ${reference.kind}`);
  }
}

export function createReportBundle(input: ReportBuildInput): ReportBundle {
  requireArtifactKind(input.artifacts.html, 'report_html');
  requireArtifactKind(input.artifacts.pdf, 'report_pdf');
  requireArtifactKind(input.artifacts.signedJson, 'report_json');

  const confirmed = input.requirements.filter(
    (requirement) =>
      requirement.confirmed && requirement.inScope && requirement.decision !== 'removed',
  );
  const confirmedIds = confirmed.map((requirement) => requirement.id);
  const resultIds = input.results.map((result) => result.requirementId);
  const uniqueResultIds = new Set(resultIds);
  if (
    confirmedIds.length === 0 ||
    uniqueResultIds.size !== resultIds.length ||
    confirmedIds.length !== resultIds.length ||
    confirmedIds.some((id) => !uniqueResultIds.has(id))
  ) {
    throw new Error('Every confirmed in-scope requirement must have exactly one result');
  }

  const coverage = calculateCoverage(
    confirmed.map((requirement) => {
      const result = input.results.find((candidate) => candidate.requirementId === requirement.id);
      if (!result) throw new Error(`Missing result for ${requirement.id}`);
      return {
        requirementId: requirement.id,
        confirmed: true,
        inScope: true,
        status: result.status,
      };
    }),
  );
  const kind = coverage.isFullyCovered && input.regressionsPassed ? 'verified' : 'partial';
  const canonicalJson = stableStringify({
    reportId: input.id,
    projectId: input.projectId,
    runId: input.runId,
    createdAt: input.createdAt,
    confirmedRequirements: confirmed,
    results: input.results,
    coverage,
    regressionsPassed: input.regressionsPassed,
    provenanceId: input.provenanceId,
  });
  const canonicalJsonSha256 = sha256(canonicalJson);

  const report = ReportSchema.parse({
    id: input.id,
    projectId: input.projectId,
    version: input.version,
    createdAt: input.createdAt,
    createdByUserId: input.createdByUserId,
    supersedesArtifactId: input.version === 1 ? null : (input.supersedesReportId ?? null),
    contentHash: canonicalJsonSha256,
    provenanceId: input.provenanceId,
    artifactType: 'report',
    runId: input.runId,
    kind,
    approvalStatus: 'draft',
    confirmedInScopeRequirementIds: confirmedIds,
    coverage,
    regressionsPassed: input.regressionsPassed,
    requirementResults: input.results,
    html: input.artifacts.html,
    pdf: input.artifacts.pdf,
    signedJson: input.artifacts.signedJson,
    approvedAt: null,
  });

  const resultById = new Map(input.results.map((result) => [result.requirementId, result]));
  const rows = confirmed
    .map((requirement) => {
      const result = resultById.get(requirement.id);
      return `<tr><th scope="row">${escapeHtml(requirement.id)}</th><td>${escapeHtml(requirement.statement)}</td><td>${escapeHtml(result?.status ?? 'not_run')}</td><td>${escapeHtml(result?.summary ?? 'No result')}</td></tr>`;
    })
    .join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${kind === 'verified' ? 'Verified' : 'Partial'} report</title></head><body><main><h1>${kind === 'verified' ? 'Verified report' : 'Partial report'}</h1><p>Intent coverage: ${coverage.percentage ?? 0}% (${coverage.verified}/${coverage.totalInScope})</p><table><thead><tr><th>Requirement</th><th>Condition</th><th>Status</th><th>Evidence summary</th></tr></thead><tbody>${rows}</tbody></table></main></body></html>`;

  return { report, html, canonicalJson, canonicalJsonSha256 };
}

export const REPORT_SIGNATURE_ALGORITHM = 'RSASSA_PKCS1_V1_5_SHA_256' as const;

export interface PdfRenderRequest {
  readonly html: string;
  readonly format: 'A4';
  readonly margins: {
    readonly top: '16mm';
    readonly right: '14mm';
    readonly bottom: '16mm';
    readonly left: '14mm';
  };
  readonly printBackground: true;
  readonly network: 'disabled';
  readonly fonts: 'local-only';
  readonly locale: 'en-US';
  readonly timezone: 'UTC';
  readonly reducedMotion: true;
}

export interface PdfRenderer {
  render(input: PdfRenderRequest): Promise<Uint8Array>;
}

export interface EvidenceSigner {
  sign(input: {
    readonly algorithm: typeof REPORT_SIGNATURE_ALGORITHM;
    readonly digestSha256: string;
  }): Promise<{
    readonly keyId: string;
    readonly algorithm: typeof REPORT_SIGNATURE_ALGORITHM;
    readonly signatureBase64: string;
  }>;
  verify(input: {
    readonly keyId: string;
    readonly algorithm: typeof REPORT_SIGNATURE_ALGORITHM;
    readonly digestSha256: string;
    readonly signatureBase64: string;
  }): Promise<boolean>;
}

export interface ImmutableReportWrite {
  readonly artifactId: string;
  readonly kind: 'report_html' | 'report_pdf' | 'report_json';
  readonly key: string;
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly mediaType: string;
  readonly noOverwrite: true;
}

export interface ImmutableReportStore {
  putImmutable(input: ImmutableReportWrite): Promise<ArtifactReference>;
  readImmutable(input: {
    readonly reference: ArtifactReference;
    readonly maxBytes: number;
  }): Promise<Uint8Array>;
}

export interface ReportEvidenceInput {
  readonly sourceSnapshot: {
    readonly id: string;
    readonly kind: 'github' | 'zip' | 'demo';
    readonly digest: string;
    readonly pinnedRevision: string;
  };
  readonly commands: readonly {
    readonly command: string;
    readonly exitCode: number;
  }[];
  readonly hashes: {
    readonly source: string;
    readonly tests: string;
    readonly patch: string | null;
  };
  readonly runnerImageDigest: string;
  readonly versions: {
    readonly tools: Readonly<Record<string, string>>;
    readonly models: Readonly<Record<string, string>>;
    readonly prompts: Readonly<Record<string, string>>;
  };
}

export interface ReportArtifactPipelineInput {
  readonly report: Omit<ReportBuildInput, 'artifacts'>;
  readonly evidence: ReportEvidenceInput;
}

export interface ReportEvidenceManifest {
  readonly schemaVersion: 1;
  readonly report: {
    readonly id: string;
    readonly projectId: string;
    readonly runId: string;
    readonly version: number;
    readonly kind: Report['kind'];
    readonly createdAt: string;
    readonly provenanceId: string;
  };
  readonly sourceSnapshot: ReportEvidenceInput['sourceSnapshot'];
  readonly requirementResults: readonly RequirementResult[];
  readonly coverage: Report['coverage'];
  readonly regressionsPassed: boolean;
  readonly commands: ReportEvidenceInput['commands'];
  readonly hashes: ReportEvidenceInput['hashes'];
  readonly runnerImageDigest: string;
  readonly versions: ReportEvidenceInput['versions'];
  readonly htmlDigest: string;
  readonly pdfDigest: string;
}

export interface SignedEvidenceEnvelope {
  readonly schemaVersion: 1;
  readonly manifest: ReportEvidenceManifest;
  readonly signature: {
    readonly algorithm: typeof REPORT_SIGNATURE_ALGORITHM;
    readonly keyId: string;
    readonly signature: string;
    readonly canonicalJsonDigest: string;
    readonly pdfDigest: string;
  };
}

export interface ReportArtifactPipelineOutput {
  readonly bundle: ReportBundle;
  readonly pdf: Uint8Array;
  readonly canonicalManifestJson: string;
  readonly signedEvidenceJson: string;
  readonly envelope: SignedEvidenceEnvelope;
  readonly artifactsVerified: true;
}

export type EvidenceVerificationFailure =
  | 'invalid_artifact_input'
  | 'invalid_json'
  | 'canonical_digest_mismatch'
  | 'signature_metadata_mismatch'
  | 'html_digest_mismatch'
  | 'pdf_digest_mismatch'
  | 'signature_invalid'
  | 'verification_unavailable';

export type EvidenceVerificationResult =
  | { readonly verified: true; readonly envelope: SignedEvidenceEnvelope }
  | { readonly verified: false; readonly reason: EvidenceVerificationFailure };

export type ReportArtifactPipelineErrorCode =
  | 'invalid_input'
  | 'rendering_failed'
  | 'invalid_pdf'
  | 'signing_failed'
  | 'storage_failed'
  | 'storage_integrity_failed'
  | 'signature_verification_failed';

const pipelineErrorMessages: Record<ReportArtifactPipelineErrorCode, string> = {
  invalid_input: 'Report evidence input is invalid',
  rendering_failed: 'Report PDF rendering failed',
  invalid_pdf: 'Report PDF rendering returned invalid data',
  signing_failed: 'Report evidence signing failed',
  storage_failed: 'Immutable report storage failed',
  storage_integrity_failed: 'Stored report artifacts failed integrity verification',
  signature_verification_failed: 'Stored report evidence could not be verified',
};

export class ReportArtifactPipelineError extends Error {
  readonly code: ReportArtifactPipelineErrorCode;

  constructor(code: ReportArtifactPipelineErrorCode) {
    super(pipelineErrorMessages[code]);
    this.name = 'ReportArtifactPipelineError';
    this.code = code;
  }
}

export function canonicalizeEvidenceManifest(value: unknown): string {
  return stableStringify(value);
}

const SHA256 = /^[0-9a-f]{64}$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]) {
  const actual = Object.keys(value).sort(compareCodePoints);
  return (
    actual.length === expected.length &&
    actual.every((key, index) => key === [...expected].sort(compareCodePoints)[index])
  );
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    isRecord(value) &&
    Object.keys(value).length > 0 &&
    Object.entries(value).every(
      ([key, entry]) =>
        key.trim().length > 0 &&
        key === key.trim() &&
        key.length <= 200 &&
        !key.includes('\0') &&
        typeof entry === 'string' &&
        entry.trim().length > 0 &&
        entry === entry.trim() &&
        entry.length <= 2_048 &&
        !entry.includes('\0'),
    )
  );
}

function isEvidenceManifest(value: unknown): value is ReportEvidenceManifest {
  if (!isRecord(value)) return false;
  if (
    !hasExactKeys(value, [
      'schemaVersion',
      'report',
      'sourceSnapshot',
      'requirementResults',
      'coverage',
      'regressionsPassed',
      'commands',
      'hashes',
      'runnerImageDigest',
      'versions',
      'htmlDigest',
      'pdfDigest',
    ]) ||
    value.schemaVersion !== 1 ||
    !isRecord(value.report) ||
    !hasExactKeys(value.report, [
      'id',
      'projectId',
      'runId',
      'version',
      'kind',
      'createdAt',
      'provenanceId',
    ]) ||
    !isBoundedText(value.report.id, 200) ||
    !isBoundedText(value.report.projectId, 200) ||
    !isBoundedText(value.report.runId, 200) ||
    !Number.isSafeInteger(value.report.version) ||
    (value.report.version as number) <= 0 ||
    (value.report.kind !== 'verified' && value.report.kind !== 'partial') ||
    !isBoundedText(value.report.createdAt, 100) ||
    !isBoundedText(value.report.provenanceId, 200) ||
    !isRecord(value.sourceSnapshot) ||
    !hasExactKeys(value.sourceSnapshot, ['id', 'kind', 'digest', 'pinnedRevision']) ||
    !isBoundedText(value.sourceSnapshot.id, 200) ||
    (value.sourceSnapshot.kind !== 'github' &&
      value.sourceSnapshot.kind !== 'zip' &&
      value.sourceSnapshot.kind !== 'demo') ||
    typeof value.sourceSnapshot.digest !== 'string' ||
    !SHA256.test(value.sourceSnapshot.digest) ||
    !isBoundedText(value.sourceSnapshot.pinnedRevision, 200) ||
    !Array.isArray(value.requirementResults) ||
    value.requirementResults.length === 0 ||
    !value.requirementResults.every(
      (result) => RequirementResultSchema.safeParse(result).success,
    ) ||
    !CoverageSummarySchema.safeParse(value.coverage).success ||
    typeof value.regressionsPassed !== 'boolean' ||
    !Array.isArray(value.commands) ||
    value.commands.length === 0 ||
    value.commands.length > 1_000 ||
    !value.commands.every(
      (command) =>
        isRecord(command) &&
        hasExactKeys(command, ['command', 'exitCode']) &&
        isBoundedText(command.command, 16_384) &&
        Number.isSafeInteger(command.exitCode),
    ) ||
    !isRecord(value.hashes) ||
    !hasExactKeys(value.hashes, ['source', 'tests', 'patch']) ||
    typeof value.hashes.source !== 'string' ||
    !SHA256.test(value.hashes.source) ||
    typeof value.hashes.tests !== 'string' ||
    !SHA256.test(value.hashes.tests) ||
    !(
      value.hashes.patch === null ||
      (typeof value.hashes.patch === 'string' && SHA256.test(value.hashes.patch))
    ) ||
    typeof value.runnerImageDigest !== 'string' ||
    !/^sha256:[0-9a-f]{64}$/.test(value.runnerImageDigest) ||
    !isRecord(value.versions) ||
    !hasExactKeys(value.versions, ['tools', 'models', 'prompts']) ||
    !isStringRecord(value.versions.tools) ||
    !isStringRecord(value.versions.models) ||
    !isStringRecord(value.versions.prompts) ||
    typeof value.htmlDigest !== 'string' ||
    !SHA256.test(value.htmlDigest) ||
    typeof value.pdfDigest !== 'string' ||
    !SHA256.test(value.pdfDigest)
  ) {
    return false;
  }
  const coverage = CoverageSummarySchema.parse(value.coverage);
  const results = value.requirementResults.map((result) => RequirementResultSchema.parse(result));
  const version = value.report.version as number;
  const reportSemantics = ReportSchema.safeParse({
    id: value.report.id,
    projectId: value.report.projectId,
    version,
    createdAt: value.report.createdAt,
    createdByUserId: 'signed-evidence-verifier',
    supersedesArtifactId: version === 1 ? null : 'signed-evidence-prior-version',
    contentHash: '0'.repeat(64),
    provenanceId: value.report.provenanceId,
    artifactType: 'report',
    runId: value.report.runId,
    kind: value.report.kind,
    approvalStatus: 'draft',
    confirmedInScopeRequirementIds: results.map((result) => result.requirementId),
    coverage,
    regressionsPassed: value.regressionsPassed,
    requirementResults: results,
    html: placeholderArtifact('signed-evidence-verifier', 'report_html'),
    pdf: placeholderArtifact('signed-evidence-verifier', 'report_pdf'),
    signedJson: placeholderArtifact('signed-evidence-verifier', 'report_json'),
    approvedAt: null,
  });
  const expectedKind = coverage.isFullyCovered && value.regressionsPassed ? 'verified' : 'partial';
  return (
    reportSemantics.success &&
    value.report.kind === expectedKind &&
    value.hashes.source === value.sourceSnapshot.digest
  );
}

function parseSignedEnvelope(value: string): SignedEvidenceEnvelope | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      !isRecord(parsed) ||
      !hasExactKeys(parsed, ['schemaVersion', 'manifest', 'signature']) ||
      parsed.schemaVersion !== 1 ||
      !isEvidenceManifest(parsed.manifest) ||
      !isRecord(parsed.signature) ||
      !hasExactKeys(parsed.signature, [
        'algorithm',
        'keyId',
        'signature',
        'canonicalJsonDigest',
        'pdfDigest',
      ]) ||
      parsed.signature.algorithm !== REPORT_SIGNATURE_ALGORITHM ||
      typeof parsed.signature.keyId !== 'string' ||
      parsed.signature.keyId.length === 0 ||
      typeof parsed.signature.signature !== 'string' ||
      !BASE64.test(parsed.signature.signature) ||
      parsed.signature.signature.length < 4 ||
      typeof parsed.signature.canonicalJsonDigest !== 'string' ||
      !SHA256.test(parsed.signature.canonicalJsonDigest) ||
      typeof parsed.signature.pdfDigest !== 'string' ||
      !SHA256.test(parsed.signature.pdfDigest)
    ) {
      return null;
    }
    canonicalizeEvidenceManifest(parsed);
    return parsed as unknown as SignedEvidenceEnvelope;
  } catch {
    return null;
  }
}

export async function verifyEvidenceArtifacts(
  input: unknown,
  signer: EvidenceSigner,
): Promise<EvidenceVerificationResult> {
  let html: string;
  let pdf: Uint8Array;
  let signedJson: string;
  try {
    if (
      !isRecord(input) ||
      typeof input.html !== 'string' ||
      !(input.pdf instanceof Uint8Array) ||
      typeof input.signedJson !== 'string'
    ) {
      return { verified: false, reason: 'invalid_artifact_input' };
    }
    html = input.html;
    pdf = input.pdf;
    signedJson = input.signedJson;
  } catch {
    return { verified: false, reason: 'invalid_artifact_input' };
  }

  const envelope = parseSignedEnvelope(signedJson);
  if (!envelope) return { verified: false, reason: 'invalid_json' };

  let canonicalManifestJson: string;
  try {
    canonicalManifestJson = canonicalizeEvidenceManifest(envelope.manifest);
  } catch {
    return { verified: false, reason: 'invalid_json' };
  }
  const canonicalJsonDigest = sha256(canonicalManifestJson);
  if (canonicalJsonDigest !== envelope.signature.canonicalJsonDigest) {
    return { verified: false, reason: 'canonical_digest_mismatch' };
  }
  if (envelope.signature.pdfDigest !== envelope.manifest.pdfDigest) {
    return { verified: false, reason: 'signature_metadata_mismatch' };
  }
  if (sha256(html) !== envelope.manifest.htmlDigest) {
    return { verified: false, reason: 'html_digest_mismatch' };
  }
  if (sha256Bytes(pdf) !== envelope.manifest.pdfDigest) {
    return { verified: false, reason: 'pdf_digest_mismatch' };
  }

  try {
    const verified = await signer.verify({
      keyId: envelope.signature.keyId,
      algorithm: envelope.signature.algorithm,
      digestSha256: canonicalJsonDigest,
      signatureBase64: envelope.signature.signature,
    });
    return verified
      ? { verified: true, envelope }
      : { verified: false, reason: 'signature_invalid' };
  } catch {
    return { verified: false, reason: 'verification_unavailable' };
  }
}

function placeholderArtifact(
  reportId: string,
  kind: 'report_html' | 'report_pdf' | 'report_json',
): ArtifactReference {
  const suffix = kind.replace('report_', '');
  return {
    artifactId: `report-${suffix}-pending-${sha256(reportId).slice(0, 32)}`,
    kind,
    bucket: 'pending',
    key: `pending/${reportId}/${suffix}`,
    sha256: '0'.repeat(64),
    sizeBytes: 0,
    mediaType:
      kind === 'report_html'
        ? 'text/html; charset=utf-8'
        : kind === 'report_pdf'
          ? 'application/pdf'
          : 'application/json',
  };
}

function validatePdf(pdf: Uint8Array) {
  return (
    pdf.byteLength >= 5 &&
    pdf[0] === 0x25 &&
    pdf[1] === 0x50 &&
    pdf[2] === 0x44 &&
    pdf[3] === 0x46 &&
    pdf[4] === 0x2d
  );
}

function validateStoredReference(
  reference: ArtifactReference,
  expected: ImmutableReportWrite,
): ArtifactReference {
  let parsed: ArtifactReference;
  try {
    parsed = ArtifactReferenceSchema.parse(reference);
  } catch {
    throw new ReportArtifactPipelineError('storage_failed');
  }
  if (
    parsed.artifactId !== expected.artifactId ||
    parsed.kind !== expected.kind ||
    parsed.key !== expected.key ||
    parsed.sha256 !== expected.sha256 ||
    parsed.sizeBytes !== expected.bytes.byteLength ||
    parsed.mediaType !== expected.mediaType
  ) {
    throw new ReportArtifactPipelineError('storage_failed');
  }
  return parsed;
}

const MAX_STORED_HTML_BYTES = 10 * 1024 * 1024;
const MAX_STORED_PDF_BYTES = 50 * 1024 * 1024;
const MAX_STORED_JSON_BYTES = 25 * 1024 * 1024;

async function readStoredArtifact(
  store: ImmutableReportStore,
  reference: ArtifactReference,
  maxBytes: number,
): Promise<Uint8Array> {
  if (reference.sizeBytes > maxBytes) {
    throw new ReportArtifactPipelineError('storage_integrity_failed');
  }
  let bytes: Uint8Array;
  try {
    bytes = await store.readImmutable({ reference, maxBytes });
  } catch {
    throw new ReportArtifactPipelineError('storage_integrity_failed');
  }
  if (
    !(bytes instanceof Uint8Array) ||
    bytes.byteLength !== reference.sizeBytes ||
    bytes.byteLength > maxBytes ||
    sha256Bytes(bytes) !== reference.sha256
  ) {
    throw new ReportArtifactPipelineError('storage_integrity_failed');
  }
  return new Uint8Array(bytes);
}

function reportWrite(
  suffix: 'html' | 'pdf' | 'json',
  kind: ImmutableReportWrite['kind'],
  bytes: Uint8Array,
  mediaType: string,
  filename: string,
): ImmutableReportWrite {
  const digest = sha256Bytes(bytes);
  return {
    artifactId: `report-${suffix}-${digest}`,
    kind,
    key: `reports/sha256/${digest}/${filename}`,
    bytes,
    sha256: digest,
    mediaType,
    noOverwrite: true,
  };
}

function isBoundedText(value: unknown, maximum: number): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value === value.trim() &&
    value.length <= maximum &&
    !value.includes('\0')
  );
}

function validateEvidenceInput(value: unknown): asserts value is ReportEvidenceInput {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      'sourceSnapshot',
      'commands',
      'hashes',
      'runnerImageDigest',
      'versions',
    ]) ||
    !isRecord(value.sourceSnapshot) ||
    !hasExactKeys(value.sourceSnapshot, ['id', 'kind', 'digest', 'pinnedRevision']) ||
    !isBoundedText(value.sourceSnapshot.id, 200) ||
    (value.sourceSnapshot.kind !== 'github' &&
      value.sourceSnapshot.kind !== 'zip' &&
      value.sourceSnapshot.kind !== 'demo') ||
    typeof value.sourceSnapshot.digest !== 'string' ||
    !SHA256.test(value.sourceSnapshot.digest) ||
    !isBoundedText(value.sourceSnapshot.pinnedRevision, 200) ||
    !Array.isArray(value.commands) ||
    value.commands.length === 0 ||
    value.commands.length > 1_000 ||
    !value.commands.every(
      (command) =>
        isRecord(command) &&
        hasExactKeys(command, ['command', 'exitCode']) &&
        isBoundedText(command.command, 16_384) &&
        Number.isSafeInteger(command.exitCode),
    ) ||
    !isRecord(value.hashes) ||
    !hasExactKeys(value.hashes, ['source', 'tests', 'patch']) ||
    typeof value.hashes.source !== 'string' ||
    !SHA256.test(value.hashes.source) ||
    value.hashes.source !== value.sourceSnapshot.digest ||
    typeof value.hashes.tests !== 'string' ||
    !SHA256.test(value.hashes.tests) ||
    !(
      value.hashes.patch === null ||
      (typeof value.hashes.patch === 'string' && SHA256.test(value.hashes.patch))
    ) ||
    typeof value.runnerImageDigest !== 'string' ||
    !/^sha256:[0-9a-f]{64}$/.test(value.runnerImageDigest) ||
    !isRecord(value.versions) ||
    !hasExactKeys(value.versions, ['tools', 'models', 'prompts']) ||
    !isStringRecord(value.versions.tools) ||
    !isStringRecord(value.versions.models) ||
    !isStringRecord(value.versions.prompts)
  ) {
    throw new ReportArtifactPipelineError('invalid_input');
  }
  try {
    canonicalizeEvidenceManifest(value);
  } catch {
    throw new ReportArtifactPipelineError('invalid_input');
  }
}

export async function buildReportArtifacts(
  input: ReportArtifactPipelineInput,
  ports: {
    readonly renderer: PdfRenderer;
    readonly signer: EvidenceSigner;
    readonly store: ImmutableReportStore;
  },
): Promise<ReportArtifactPipelineOutput> {
  validateEvidenceInput(input.evidence);
  const pendingArtifacts = {
    html: placeholderArtifact(input.report.id, 'report_html'),
    pdf: placeholderArtifact(input.report.id, 'report_pdf'),
    signedJson: placeholderArtifact(input.report.id, 'report_json'),
  };
  const pendingBundle = createReportBundle({ ...input.report, artifacts: pendingArtifacts });

  let pdf: Uint8Array;
  try {
    pdf = await ports.renderer.render({
      html: pendingBundle.html,
      format: 'A4',
      margins: { top: '16mm', right: '14mm', bottom: '16mm', left: '14mm' },
      printBackground: true,
      network: 'disabled',
      fonts: 'local-only',
      locale: 'en-US',
      timezone: 'UTC',
      reducedMotion: true,
    });
  } catch {
    throw new ReportArtifactPipelineError('rendering_failed');
  }
  if (!(pdf instanceof Uint8Array) || !validatePdf(pdf)) {
    throw new ReportArtifactPipelineError('invalid_pdf');
  }

  const manifest: ReportEvidenceManifest = {
    schemaVersion: 1,
    report: {
      id: pendingBundle.report.id,
      projectId: pendingBundle.report.projectId,
      runId: pendingBundle.report.runId,
      version: pendingBundle.report.version,
      kind: pendingBundle.report.kind,
      createdAt: pendingBundle.report.createdAt,
      provenanceId: pendingBundle.report.provenanceId,
    },
    sourceSnapshot: input.evidence.sourceSnapshot,
    requirementResults: pendingBundle.report.requirementResults,
    coverage: pendingBundle.report.coverage,
    regressionsPassed: pendingBundle.report.regressionsPassed,
    commands: input.evidence.commands,
    hashes: input.evidence.hashes,
    runnerImageDigest: input.evidence.runnerImageDigest,
    versions: input.evidence.versions,
    htmlDigest: sha256(pendingBundle.html),
    pdfDigest: sha256Bytes(pdf),
  };
  const canonicalManifestJson = canonicalizeEvidenceManifest(manifest);
  const canonicalJsonDigest = sha256(canonicalManifestJson);

  let signed: Awaited<ReturnType<EvidenceSigner['sign']>>;
  try {
    signed = await ports.signer.sign({
      algorithm: REPORT_SIGNATURE_ALGORITHM,
      digestSha256: canonicalJsonDigest,
    });
  } catch {
    throw new ReportArtifactPipelineError('signing_failed');
  }
  if (
    signed.algorithm !== REPORT_SIGNATURE_ALGORITHM ||
    signed.keyId.length === 0 ||
    !BASE64.test(signed.signatureBase64) ||
    signed.signatureBase64.length < 4
  ) {
    throw new ReportArtifactPipelineError('signing_failed');
  }

  const envelope: SignedEvidenceEnvelope = {
    schemaVersion: 1,
    manifest,
    signature: {
      algorithm: signed.algorithm,
      keyId: signed.keyId,
      signature: signed.signatureBase64,
      canonicalJsonDigest,
      pdfDigest: manifest.pdfDigest,
    },
  };
  const signedEvidenceJson = canonicalizeEvidenceManifest(envelope);
  const initialVerification = await verifyEvidenceArtifacts(
    { html: pendingBundle.html, pdf, signedJson: signedEvidenceJson },
    ports.signer,
  );
  if (!initialVerification.verified) {
    throw new ReportArtifactPipelineError('signature_verification_failed');
  }
  const encoder = new TextEncoder();
  const htmlWrite = reportWrite(
    'html',
    'report_html',
    encoder.encode(pendingBundle.html),
    'text/html; charset=utf-8',
    'report.html',
  );
  const pdfWrite = reportWrite('pdf', 'report_pdf', pdf, 'application/pdf', 'report.pdf');
  const jsonWrite = reportWrite(
    'json',
    'report_json',
    encoder.encode(signedEvidenceJson),
    'application/json',
    'evidence.json',
  );

  let htmlReference: ArtifactReference;
  let pdfReference: ArtifactReference;
  let jsonReference: ArtifactReference;
  try {
    htmlReference = validateStoredReference(await ports.store.putImmutable(htmlWrite), htmlWrite);
    pdfReference = validateStoredReference(await ports.store.putImmutable(pdfWrite), pdfWrite);
    jsonReference = validateStoredReference(await ports.store.putImmutable(jsonWrite), jsonWrite);
  } catch (error) {
    if (error instanceof ReportArtifactPipelineError) throw error;
    throw new ReportArtifactPipelineError('storage_failed');
  }

  let storedHtml: string;
  let storedPdf: Uint8Array;
  let storedSignedEvidenceJson: string;
  try {
    const storedHtmlBytes = await readStoredArtifact(
      ports.store,
      htmlReference,
      MAX_STORED_HTML_BYTES,
    );
    storedPdf = await readStoredArtifact(ports.store, pdfReference, MAX_STORED_PDF_BYTES);
    const storedJsonBytes = await readStoredArtifact(
      ports.store,
      jsonReference,
      MAX_STORED_JSON_BYTES,
    );
    const decoder = new TextDecoder('utf-8', { fatal: true });
    storedHtml = decoder.decode(storedHtmlBytes);
    storedSignedEvidenceJson = decoder.decode(storedJsonBytes);
  } catch (error) {
    if (error instanceof ReportArtifactPipelineError) throw error;
    throw new ReportArtifactPipelineError('storage_integrity_failed');
  }

  const verification = await verifyEvidenceArtifacts(
    { html: storedHtml, pdf: storedPdf, signedJson: storedSignedEvidenceJson },
    ports.signer,
  );
  if (!verification.verified) {
    throw new ReportArtifactPipelineError('signature_verification_failed');
  }

  const bundle = createReportBundle({
    ...input.report,
    artifacts: {
      html: htmlReference,
      pdf: pdfReference,
      signedJson: jsonReference,
    },
  });
  if (bundle.html !== storedHtml) {
    throw new ReportArtifactPipelineError('storage_integrity_failed');
  }

  return {
    bundle,
    pdf: storedPdf,
    canonicalManifestJson: canonicalizeEvidenceManifest(verification.envelope.manifest),
    signedEvidenceJson: storedSignedEvidenceJson,
    envelope: verification.envelope,
    artifactsVerified: true,
  };
}
