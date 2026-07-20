import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DemoExperience } from './demo-experience';

describe('DemoExperience', () => {
  it.each(['dashboard-new', 'project-connect', 'report', 'publish'] as const)(
    'keeps the deterministic demo label visible on %s',
    (view) => {
      render(<DemoExperience view={view} />);

      expect(
        screen.getByText('Demo workspace — deterministic sample evidence', { exact: true }),
      ).toBeVisible();
    },
  );

  it.each(['report', 'publish'] as const)(
    'discloses the public submission boundary on %s',
    (view) => {
      render(<DemoExperience view={view} />);

      expect(
        screen.getByText(
          'This public submission uses deterministic sample evidence, not live repository execution or publication.',
          { exact: true },
        ),
      ).toBeVisible();
    },
  );

  it('explains the six-stage production target after the dashboard safety boundary', () => {
    const { container } = render(<DemoExperience view="dashboard-new" />);
    const section = screen.getByRole('region', {
      name: 'How SpecProof turns intent into evidence',
    });
    const stageLabels = within(section)
      .getAllByRole('listitem')
      .map((item) => within(item).getByRole('heading', { level: 3 }).textContent);
    const architectureCopy = section.textContent ?? '';

    expect(stageLabels).toEqual(['Project', 'Intent', 'Plan', 'Verify', 'Resolve', 'Report']);
    expect(architectureCopy).toContain('deterministic coverage');
    expect(architectureCopy).toContain('explicit human approval');
    expect(architectureCopy).toContain('GitHub/ZIP inputs');
    expect(architectureCopy).toContain('Step Functions Standard');
    expect(architectureCopy).toContain('ephemeral ECS/Fargate tasks');
    expect(architectureCopy).toContain('PostgreSQL/S3 provenance');
    expect(architectureCopy).toContain('KMS-signed reports');
    expect(architectureCopy).toContain(
      'These live integrations are the production target and are not executed by the public fixture demo.',
    );
    expect(architectureCopy).not.toContain('Firecracker');
    expect(
      container.querySelectorAll('.first-use-main .button-primary'),
    ).toHaveLength(1);
  });

  it('shows the neutral submission notice below the first-use lifecycle preview', () => {
    const { container } = render(<DemoExperience view="dashboard-new" />);
    const lifecycle = container.querySelector('.lifecycle-preview');
    const notice = container.querySelector('.submission-notice');

    if (!lifecycle || !notice) throw new Error('Expected lifecycle preview and submission notice');
    expect(notice).toHaveTextContent(
      'This public submission uses deterministic sample evidence, not live repository execution or publication.',
    );
    expect(
      lifecycle.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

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
