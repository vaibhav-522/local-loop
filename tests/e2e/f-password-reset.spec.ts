import { test, expect } from '@playwright/test';
import { closeDb } from './helpers';

/**
 * F — Password reset: request flow with anti-enumeration messaging.
 * (The reset link itself is simulated to the server console — see README §9.)
 */

test.afterAll(async () => {
  await closeDb();
});

test('F: reset request for a real account shows the generic success message', async ({ page }) => {
  await page.goto('/forgot-password');
  await expect(page.getByText('Forgot your password?')).toBeVisible();

  await page.locator('#email').fill('customer3@localloop.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();

  const status = page.getByRole('status');
  await expect(status).toBeVisible({ timeout: 15_000 });
  await expect(status).toContainText('If an account exists for that email');
  await expect(page).toHaveURL(/\/forgot-password/);
});

test('F: unknown email gets the exact same message (no enumeration)', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.locator('#email').fill('not-a-real-user@localloop.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();

  const status = page.getByRole('status');
  await expect(status).toBeVisible({ timeout: 15_000 });
  await expect(status).toContainText('If an account exists for that email');
  await expect(status).not.toContainText('not found');
});

test('F: invalid email is blocked client-side', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.locator('#email').fill('not-an-email');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('F: reset-password page renders the token form', async ({ page }) => {
  await page.goto('/reset-password?token=sometoken123');
  await expect(page.getByText('Set a new password')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update password' })).toBeVisible();
  // Regression guard for the Zod v4 .omit() crash this page once had:
  await expect(page.locator('text=Application error')).toHaveCount(0);
  await expect(page.locator('#password')).toBeVisible();
});
