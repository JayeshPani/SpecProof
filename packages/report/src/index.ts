import { createHash } from 'node:crypto';

import {
  ReportSchema,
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

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, stableValue(nested)]),
    );
  }
  return value;
}

const stableStringify = (value: unknown) => JSON.stringify(stableValue(value));
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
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
