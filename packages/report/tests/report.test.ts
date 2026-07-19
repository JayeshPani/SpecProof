import type {
  ArtifactReference,
  RequirementDefinition,
  RequirementResult,
} from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import { createReportBundle } from '../src/index.js';

const artifact = (kind: ArtifactReference['kind'], id: string): ArtifactReference => ({
  artifactId: id,
  kind,
  bucket: 'specproof-artifacts',
  key: `reports/${id}`,
  sha256: 'a'.repeat(64),
  sizeBytes: 100,
  mediaType: kind === 'report_html' ? 'text/html' : 'application/octet-stream',
});

const requirements: RequirementDefinition[] = ['REQ-01', 'REQ-02'].map((id) => ({
  id,
  statement: id === 'REQ-01' ? 'Escape <unsafe> report text' : 'Use reset links once',
  origin: 'explicit',
  decision: 'accepted',
  confirmed: true,
  inScope: true,
  optional: false,
}));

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
            artifact: artifact('evidence', `evidence-${requirementId}`),
            summary: 'Executed acceptance evidence',
            executed: true,
          },
        ]
      : [],
});

const input = (results: RequirementResult[], regressionsPassed: boolean) => ({
  id: 'report-1',
  projectId: 'project-1',
  runId: 'run-1',
  version: 1,
  createdAt: '2026-07-17T12:00:00.000Z',
  createdByUserId: 'user-1',
  provenanceId: 'provenance-1',
  requirements,
  results,
  regressionsPassed,
  artifacts: {
    html: artifact('report_html', 'html'),
    pdf: artifact('report_pdf', 'pdf'),
    signedJson: artifact('report_json', 'json'),
  },
});

describe('deterministic report bundle', () => {
  it('creates a verified report only from exact passing evidence and green regressions', () => {
    const bundle = createReportBundle(
      input([result('REQ-01', 'verified'), result('REQ-02', 'verified')], true),
    );

    expect(bundle.report.kind).toBe('verified');
    expect(bundle.report.coverage).toMatchObject({
      verified: 2,
      totalInScope: 2,
      percentage: 100,
      isFullyCovered: true,
    });
    expect(bundle.html).toContain('Verified report');
    expect(bundle.html).toContain('Escape &lt;unsafe&gt; report text');
    expect(bundle.canonicalJsonSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('keeps unmet, inconclusive and not-run conditions uncovered in a partial report', () => {
    const bundle = createReportBundle(
      input([result('REQ-01', 'verified'), result('REQ-02', 'inconclusive')], true),
    );

    expect(bundle.report.kind).toBe('partial');
    expect(bundle.report.coverage).toMatchObject({ verified: 1, totalInScope: 2, percentage: 50 });
  });

  it('never labels a fully covered run verified when regressions failed', () => {
    const bundle = createReportBundle(
      input([result('REQ-01', 'verified'), result('REQ-02', 'verified')], false),
    );

    expect(bundle.report.kind).toBe('partial');
    expect(bundle.report.coverage.isFullyCovered).toBe(true);
    expect(bundle.report.regressionsPassed).toBe(false);
  });

  it('rejects missing, substituted, duplicate, or wrongly typed report artifacts', () => {
    expect(() => createReportBundle(input([result('REQ-01', 'verified')], true))).toThrow(
      /exactly one result/i,
    );
    expect(() =>
      createReportBundle({
        ...input([result('REQ-01', 'verified'), result('REQ-02', 'verified')], true),
        artifacts: {
          ...input([], true).artifacts,
          html: artifact('report_json', 'wrong-kind'),
        },
      }),
    ).toThrow(/report_html/i);
  });
});
