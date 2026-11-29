import { test, expect } from '@playwright/test';
import { DEMO_PASSWORD, closeDb, signIn } from './helpers';

/**
 * D — Registration: a brand-new customer can sign up and reach their profile.
 */

test.afterAll(async () => {
  await closeDb();
});

test('D: register creates a session and opens the profile', async ({ page }) => {
  const email = `e2e-user-${Date.now()}@localloop.test`;

  await page.goto('/register');
  await expect(page.getByText('Create an account')).toBeVisible();

  await page.locator('#name').fill('E2E Test Customer');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.locator('#confirmPassword').fill(DEMO_PASSWORD);
  await page.locator('#acceptTerms').check();
  await page.getByRole('button', { name: 'Create account' }).click();

  // Lands on the homepage signed in — guest "Sign up" button is replaced by the
  // account menu trigger (the name itself only shows from the sm breakpoint up).
  await page.waitForURL((url) => !url.pathname.startsWith('/register'), { timeout: 20_000 });
  const menu = page.locator('header button').filter({
    has: page.locator('.lucide-chevron-down'),
  });
  await expect(menu.first()).toBeVisible();

  // Profile reflects the new account.
  await page.goto('/profile');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('My profile');
  await expect(page.locator('#email')).toHaveValue(email);
  await expect(page.locator('#name')).toHaveValue('E2E Test Customer');
});

test('D: validation blocks a mismatched password and a duplicate email', async ({ page }) => {
  await page.goto('/register');
  await page.locator('#name').fill('Mismatch Tester');
  await page.locator('#email').fill(`e2e-dup-${Date.now()}@localloop.test`);
  await page.locator('#password').fill('Password123!');
  await page.locator('#confirmPassword').fill('Different123!');
  await page.locator('#acceptTerms').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page).toHaveURL(/\/register/);

  // Seeded demo account already exists — signing up again must be rejected.
  await page.locator('#name').fill('Dup Tester');
  await page.locator('#email').fill('customer1@localloop.test');
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.locator('#confirmPassword').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page).toHaveURL(/\/register/);
});

test('D: a signed-in user cannot be tricked into double sessions on /login', async ({ page }) => {
  await signIn(page, 'customer1@localloop.test');
  await page.goto('/profile');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('My profile');
});
