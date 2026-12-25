import { expect, test } from '@playwright/test';

const password = process.env.SEED_TEST_PASSWORD;
test.skip(!password, 'SEED_TEST_PASSWORD is required for seeded account E2E tests');

test('procurement officer opens vendor review and legal document', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('eproc-test-procurement-officer@example.test');
  await page.getByLabel('Password').fill(password!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/vendors');
  await page.getByRole('textbox', { name: 'Search vendors' }).fill('TEST Vendor Review');
  const row = page.getByRole('row').filter({ hasText: 'TEST Vendor Review' }).first();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /Actions for/ }).click();
  await row.getByRole('link', { name: 'Review vendor' }).click();
  await expect(page.getByRole('heading', { name: /TEST Vendor Review/ })).toBeVisible();
  await expect(page.getByText(/TEST-legal-.*\.pdf/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});
