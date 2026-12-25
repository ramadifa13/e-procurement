import { expect, test } from '@playwright/test';

const password = process.env.SEED_TEST_PASSWORD;
test.skip(!password, 'SEED_TEST_PASSWORD is required for seeded account E2E tests');

const roles = [
  'super-admin', 'requester', 'procurement-officer', 'procurement-manager',
  'tender-committee', 'finance', 'warehouse', 'legal', 'management', 'auditor', 'vendor',
];
for (const role of roles) {
  test(`${role} signs in and opens dashboard`, async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(`eproc-test-${role}@example.test`);
    await page.getByLabel('Password').fill(password!);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  });
}
