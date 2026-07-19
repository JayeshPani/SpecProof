import { describe, expect, it } from 'vitest';

import { CoverageSummarySchema, calculateCoverage } from '../src/index.js';

describe('calculateCoverage', () => {
  it('computes the primary 2-of-4 result as 50 percent', () => {
    const coverage = calculateCoverage([
      condition('r1', 'verified'),
      condition('r2', 'verified'),
      condition('r3', 'unmet'),
      condition('r4', 'inconclusive'),
    ]);

    expect(coverage).toEqual({
      verified: 2,
      totalInScope: 4,
      uncovered: 2,
      percentage: 50,
      isFullyCovered: false,
    });
  });

  it('keeps inconclusive and not-run requirements uncovered', () => {
    const coverage = calculateCoverage([
      condition('r1', 'verified'),
      condition('r2', 'inconclusive'),
      condition('r3', 'not_run'),
    ]);

    expect(coverage.verified).toBe(1);
    expect(coverage.uncovered).toBe(2);
    expect(coverage.percentage).toBeCloseTo(33.3333333333);
  });

  it('excludes unconfirmed and out-of-scope requirements', () => {
    const coverage = calculateCoverage([
      condition('r1', 'verified'),
      { ...condition('r2', 'verified'), confirmed: false },
      { ...condition('r3', 'out_of_scope'), inScope: false },
    ]);

    expect(coverage).toEqual({
      verified: 1,
      totalInScope: 1,
      uncovered: 0,
      percentage: 100,
      isFullyCovered: true,
    });
  });

  it('does not claim full coverage when there is no denominator', () => {
    const coverage = calculateCoverage([{ ...condition('r1', 'out_of_scope'), inScope: false }]);

    expect(coverage.percentage).toBeNull();
    expect(coverage.isFullyCovered).toBe(false);
  });

  it('rejects an out-of-scope status that is still marked in scope', () => {
    expect(() => calculateCoverage([condition('r1', 'out_of_scope')])).toThrow();
  });

  it('rejects manipulated derived coverage fields', () => {
    expect(
      CoverageSummarySchema.safeParse({
        verified: 2,
        totalInScope: 4,
        uncovered: 2,
        percentage: 100,
        isFullyCovered: true,
      }).success,
    ).toBe(false);
  });
});

function condition(
  requirementId: string,
  status: 'verified' | 'unmet' | 'inconclusive' | 'not_run' | 'out_of_scope',
) {
  return { requirementId, status, confirmed: true, inScope: true } as const;
}
