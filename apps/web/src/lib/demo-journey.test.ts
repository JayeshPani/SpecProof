import { describe, expect, it } from 'vitest';

import {
  DEMO_REQUIREMENTS,
  getCoverageSummary,
  getDemoSnapshot,
  getStagePresentation,
} from './demo-journey';

describe('demo verification journey', () => {
  it('presents the defining partial result with deterministic coverage', () => {
    const snapshot = getDemoSnapshot('results');
    const coverage = getCoverageSummary(snapshot.requirements);

    expect(snapshot.existingTests).toEqual({ passed: 14, total: 14 });
    expect(snapshot.generatedTests).toEqual({ passed: 2, total: 4 });
    expect(coverage).toEqual({ verified: 2, inScope: 4, percentage: 50 });
  });

  it('does not count inconclusive, not-run, or out-of-scope requirements as verified', () => {
    const coverage = getCoverageSummary([
      { ...DEMO_REQUIREMENTS[0]!, status: 'verified' },
      { ...DEMO_REQUIREMENTS[1]!, status: 'inconclusive' },
      { ...DEMO_REQUIREMENTS[2]!, status: 'not_run' },
      { ...DEMO_REQUIREMENTS[3]!, status: 'out_of_scope' },
    ]);

    expect(coverage).toEqual({ verified: 1, inScope: 3, percentage: 33 });
  });

  it('makes one safe next action dominant for each journey state', () => {
    expect(getStagePresentation('project-connect').primaryAction).toBe('Import repository');
    expect(getStagePresentation('intent-review').primaryAction).toBe('Confirm 4 requirements');
    expect(getStagePresentation('results').primaryAction).toBe('Review first unmet requirement');
    expect(getStagePresentation('report').primaryAction).toBe('Create verified pull request');
  });
});
