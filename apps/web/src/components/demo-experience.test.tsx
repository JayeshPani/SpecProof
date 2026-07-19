import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DemoExperience } from './demo-experience';

describe('DemoExperience', () => {
  it('renders the approved partial-failure results as an evidence-first checkpoint', () => {
    render(<DemoExperience view="results" />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Two requirements are unmet' }),
    ).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('14 / 14')).toBeInTheDocument();
    expect(screen.getByText('2 / 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review first unmet requirement' })).toHaveAttribute(
      'href',
      '/demo/resolve-evidence',
    );

    const stageNavigation = screen.getByRole('navigation', { name: 'Verification stages' });
    expect(within(stageNavigation).getAllByRole('listitem')).toHaveLength(6);
    expect(within(stageNavigation).getByText('Verify').closest('a')).toHaveAttribute(
      'aria-current',
      'step',
    );
  });

  it('shows future-stage prerequisites on the project checkpoint', () => {
    render(<DemoExperience view="project-connect" />);

    expect(screen.getByRole('link', { name: 'Project' })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Confirm the source first.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Import repository' })).toHaveAttribute(
      'href',
      '/demo/project-pinned',
    );
  });

  it('requires a real inferred-requirement decision before confirmation', () => {
    render(<DemoExperience view="intent-review" />);

    const confirm = screen.getByRole('link', { name: 'Confirm 4 requirements' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Resolve the inferred requirement to continue.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove inferred requirement' }));

    expect(screen.queryByText('1 decision needed')).not.toBeInTheDocument();
    expect(confirm).not.toHaveAttribute('aria-disabled');
    expect(confirm).toHaveAttribute('href', '/demo/plan');
  });

  it('never labels a system error as a requirement failure', () => {
    render(<DemoExperience view="verify-live" operationalState="system-error" />);

    expect(screen.getByRole('alert')).toHaveTextContent('System error');
    expect(screen.getByRole('alert')).toHaveTextContent('No requirement conclusion was reached');
  });

  it('provides a desktop handoff instead of mobile patch approval parity', () => {
    render(<DemoExperience view="resolve-proposal" />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Continue on a desktop to review and approve this sandbox patch safely.',
    );
  });

  it('returns from publication with original and current coverage visible', () => {
    render(<DemoExperience view="dashboard-resume" operationalState="completed" />);

    expect(screen.getByText('Original coverage 50% · Current coverage 100%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View verified report' })).toHaveAttribute(
      'href',
      '/demo/report',
    );
  });
});
