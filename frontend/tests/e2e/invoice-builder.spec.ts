import { test, expect } from '@playwright/test';

test('live A4 preview updates total', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Quotes & Invoices' }).click();

  await expect(page.getByText('Live A4 Preview')).toBeVisible();
  await page.getByRole('button', { name: /Save Invoice/i }).click();
  await expect(page.getByText('Total')).toBeVisible();
});