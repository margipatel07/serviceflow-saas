import { test, expect } from '@playwright/test';

test('create a booking from quick book', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Bookings' }).click();

  await page.getByPlaceholder('Appointment title').fill('QA Automation Checkup');
  await page.getByRole('button', { name: 'Create Booking' }).click();
  await expect(page.getByText('QA Automation Checkup')).toBeVisible();
});