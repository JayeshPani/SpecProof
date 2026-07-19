import { CoverageConditionSchema, CoverageSummarySchema } from './schemas.js';
import type { CoverageCondition, CoverageSummary } from './schemas.js';

/**
 * Coverage is deterministic: verified confirmed in-scope requirements divided
 * by all confirmed in-scope requirements. Inconclusive and not-run conditions
 * remain uncovered; out-of-scope and unconfirmed conditions are excluded.
 */
export function calculateCoverage(conditions: readonly CoverageCondition[]): CoverageSummary {
  const parsedConditions = conditions.map((condition) => CoverageConditionSchema.parse(condition));
  const eligible = parsedConditions.filter(
    (condition) => condition.confirmed && condition.inScope && condition.status !== 'out_of_scope',
  );
  const verified = eligible.filter((condition) => condition.status === 'verified').length;
  const totalInScope = eligible.length;
  const uncovered = totalInScope - verified;
  const percentage = totalInScope === 0 ? null : (verified / totalInScope) * 100;

  return CoverageSummarySchema.parse({
    verified,
    totalInScope,
    uncovered,
    percentage,
    isFullyCovered: totalInScope > 0 && verified === totalInScope,
  });
}
