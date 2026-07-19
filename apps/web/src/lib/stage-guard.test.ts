import { describe, expect, it } from 'vitest';

import { guardStage, STAGES } from './stage-guard';

describe('stage guard', () => {
  it('keeps completed and current stages viewable', () => {
    expect(guardStage('intent', 'verify')).toEqual({ allowed: true, stage: 'intent' });
    expect(guardStage('verify', 'verify')).toEqual({ allowed: true, stage: 'verify' });
  });

  it('redirects future stages to the current actionable stage with a prerequisite', () => {
    expect(guardStage('report', 'plan')).toEqual({
      allowed: false,
      stage: 'plan',
      reason: 'Complete Plan before opening Report.',
    });
  });

  it('keeps the canonical stage order stable', () => {
    expect(STAGES).toEqual(['project', 'intent', 'plan', 'verify', 'resolve', 'report']);
  });
});
