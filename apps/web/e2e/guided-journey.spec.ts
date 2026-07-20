import { expect, test } from '@playwright/test';

test('guides one developer from project selection to a verified report', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByText('Demo workspace — deterministic sample evidence', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Start verification' }).click();
  await expect(page).toHaveURL(/\/demo\/project-connect$/);

  await page.getByRole('radio', { name: /Demonstration repository/ }).click();
  await page.getByRole('link', { name: 'Import repository' }).click();
  await page.getByRole('link', { name: 'Continue to intent' }).click();
  await page.getByRole('link', { name: 'Generate requirements' }).click();

  const confirmRequirements = page.getByRole('link', { name: 'Confirm 4 requirements' });
  await expect(confirmRequirements).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Remove inferred requirement' }).click();
  await expect(confirmRequirements).not.toHaveAttribute('aria-disabled', 'true');
  await confirmRequirements.click();

  await page.getByRole('link', { name: 'Run verification in sandbox' }).click();
  await page.getByRole('link', { name: 'Leave and notify me' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two requirements are unmet');
  await expect(page.getByText('50%', { exact: true })).toBeVisible();
  await expect(page.getByText('14 / 14', { exact: true })).toBeVisible();
  await expect(page.getByText('2 / 4', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Review first unmet requirement' }).click();
  await page.getByRole('link', { name: 'Generate sandbox fix' }).click();
  await page.getByRole('link', { name: 'Apply in sandbox' }).click();
  await page.getByRole('link', { name: 'Reverify patch' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('4 of 4 requirements verified');
  await expect(
    page.getByLabel('Reverification summary').getByText('100%', { exact: true }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'View verified report' }).click();
  await expect(
    page.getByText('Demo workspace — deterministic sample evidence', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Immutable report v1', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Create verified pull request' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Create a verified pull request',
  );
  await page.getByRole('link', { name: 'Create verified pull request' }).click();

  await expect(page).toHaveURL(/\/demo\/dashboard-resume\?state=completed$/);
  await expect(page.getByText('Original coverage 50% · Current coverage 100%')).toBeVisible();
});

test('hands mobile patch approval to a desktop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/demo/resolve-proposal');

  await expect(
    page.getByText('Demo workspace — deterministic sample evidence', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('status').filter({
      hasText: 'Continue on a desktop to review and approve this sandbox patch safely.',
    }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Apply in sandbox' })).toBeHidden();
});
