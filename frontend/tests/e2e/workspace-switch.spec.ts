import { test, expect } from '@playwright/test';

test('sign in and switch workspace', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Active Services')).toBeVisible();

  const switcher = page.getByLabel('Workspace Switcher');
  await switcher.selectOption('metro-auto-care');
  await expect(page.getByText('metro-auto-care').first()).toBeVisible();
});