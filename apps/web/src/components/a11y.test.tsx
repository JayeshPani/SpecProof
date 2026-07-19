import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { describe, expect, it } from 'vitest';

import { DEMO_VIEWS } from '@/lib/demo-journey';

import { DemoExperience } from './demo-experience';

describe('guided flow accessibility', () => {
  it.each(DEMO_VIEWS)('has no automated accessibility violations in %s', async (view) => {
    const { container } = render(<DemoExperience view={view} />);
    const result = await axe(container);

    expect(result.violations).toEqual([]);
  });
});
