import { test, expect } from '@playwright/test';
import { closeDb, signIn } from './helpers';

/**
 * E — Login: rejection of bad credentials, successful session, logout.
 */

test.afterAll(async () => {
  await closeDb();
});

test('E: wrong password is rejected with an inline error', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('Welcome back')).toBeVisible();

  await page.locator('#email').fill('customer1@localloop.test');
  await page.locator('#password').fill('definitely-wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('E: unknown account is rejected generically (no user enumeration)', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#email').fill('nobody-here@localloop.test');
  await page.locator('#password').fill('whatever12345');
  await page.getByRole('button', { name: 'Sign in' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  // Same class of message as the wrong-password case — no "user not found" leak.
  await expect(alert).not.toContainText('not exist');
  await expect(page).toHaveURL(/\/login/);
});

test('E: valid credentials open a session that logout ends', async ({ page }) => {
  await signIn(page, 'customer1@localloop.test');

  // Signed in: account menu (trigger button with chevron) replaces guest buttons.
  const menu = page.locator('header button').filter({
    has: page.locator('.lucide-chevron-down'),
  });
  await expect(menu.first()).toBeVisible();

  await page.goto('/my-bookings');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('My bookings');

  // Log out through the account menu.
  await page.goto('/');
  await menu.first().click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();

  // Guest header state — "Sign up" is visible at every viewport (the "Log in"
  // button is desktop-only and the mobile drawer starts closed).
  await expect(page.getByRole('link', { name: 'Sign up' })).toBeVisible({ timeout: 15_000 });
  await expect(
    page.locator('header button').filter({ has: page.locator('.lucide-chevron-down') }),
  ).toHaveCount(0);

  // Protected page is no longer reachable.
  await page.goto('/my-bookings');
  await expect(page).toHaveURL(/\/login/);
});
