import { describe, expect, it } from 'vitest';

import { calculateCoverage, resolveStageTransition } from '../src/index.js';

describe('resolveStageTransition', () => {
  it('blocks an incomplete guided stage', () => {
    expect(
      resolveStageTransition({ currentStage: 'intent', currentStageComplete: false }),
    ).toMatchObject({ allowed: false, from: 'intent' });
  });

  it('moves completed guided stages forward one checkpoint', () => {
    expect(
      resolveStageTransition({ currentStage: 'intent', currentStageComplete: true }),
    ).toMatchObject({ allowed: true, from: 'intent', to: 'plan', skippedStages: [] });
  });

  it('skips Resolve on a fully covered, regression-free run', () => {
    const result = resolveStageTransition({
      currentStage: 'verify',
      currentStageComplete: true,
      verification: {
        status: 'succeeded',
        coverage: calculateCoverage([
          { requirementId: 'r1', confirmed: true, inScope: true, status: 'verified' },
        ]),
        regressionChecksPassed: true,
      },
    });

    expect(result).toMatchObject({
      allowed: true,
      from: 'verify',
      to: 'report',
      skippedStages: ['resolve'],
    });
  });

  it('opens Resolve when a completed run has uncovered requirements', () => {
    const result = resolveStageTransition({
      currentStage: 'verify',
      currentStageComplete: true,
      verification: {
        status: 'succeeded',
        coverage: calculateCoverage([
          { requirementId: 'r1', confirmed: true, inScope: true, status: 'verified' },
          { requirementId: 'r2', confirmed: true, inScope: true, status: 'unmet' },
        ]),
        regressionChecksPassed: true,
      },
    });

    expect(result).toMatchObject({ allowed: true, to: 'resolve', skippedStages: [] });
  });

  it('derives full coverage from counts instead of trusting a boolean', () => {
    const result = resolveStageTransition({
      currentStage: 'verify',
      currentStageComplete: true,
      verification: {
        status: 'succeeded',
        coverage: {
          verified: 2,
          totalInScope: 4,
          uncovered: 2,
          percentage: 50,
          isFullyCovered: true,
        },
        regressionChecksPassed: true,
      },
    });

    expect(result).toMatchObject({ allowed: true, to: 'resolve', skippedStages: [] });
  });

  it('does not turn a system failure into a requirement failure', () => {
    const result = resolveStageTransition({
      currentStage: 'verify',
      currentStageComplete: true,
      verification: {
        status: 'failed',
        coverage: calculateCoverage([
          { requirementId: 'r1', confirmed: true, inScope: true, status: 'not_run' },
        ]),
        regressionChecksPassed: false,
      },
    });

    expect(result).toMatchObject({
      allowed: true,
      to: 'report',
      skippedStages: ['resolve'],
    });
  });

  it('allows an explicit partial report without pretending Resolve completed', () => {
    expect(
      resolveStageTransition({
        currentStage: 'resolve',
        currentStageComplete: false,
        continueToPartialReport: true,
      }),
    ).toMatchObject({ allowed: true, to: 'report' });
  });
});
