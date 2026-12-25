import { expect, test } from '@playwright/test';

const password = process.env.SEED_TEST_PASSWORD;
test.skip(!password, 'SEED_TEST_PASSWORD is required for seeded account E2E tests');

test('vendor sees eligibility and current legal document', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('eproc-test-vendor@example.test');
  await page.getByLabel('Password').fill(password!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/vendor/profile');
  await expect(page.getByRole('heading', { name: 'Company profile' })).toBeVisible();
  await expect(page.getByText('TEST legal document.pdf')).toBeVisible();
  await expect(page.getByLabel('Vendor document type')).toBeVisible();
  await expect(page.getByLabel('Document expiry date')).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});
