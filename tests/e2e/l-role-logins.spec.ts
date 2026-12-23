import { test, expect } from '@playwright/test';
import { closeDb, DEMO_PASSWORD } from './helpers';

/**
 * L — Three login entrances (customer / organizer / admin).
 * Each entrance accepts only its own roles (ADMIN satisfies every entrance),
 * rejects the others with an inline alert, and never leaves a rejected
 * visitor holding a session. Authorization itself is re-checked server-side
 * by the dashboard layout/page guards — spec K covers those.
 */

test.afterAll(async () => {
  await closeDb();
});

async function fillAndSubmit(page: import('@playwright/test').Page, email: string) {
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('L: organizer entrance rejects a customer without leaving a session', async ({ page }) => {
  await page.goto('/organizer/login');
  await expect(page.getByText('Organizer entrance')).toBeVisible();

  await fillAndSubmit(page, 'customer1@localloop.test');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/organizer\/login/);

  // The rejected sign-in was rolled back: protected pages still bounce.
  await page.goto('/organizer');
  await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
});

test('L: organizer entrance signs organizers in to their dashboard', async ({ page }) => {
  await page.goto('/organizer/login');
  await fillAndSubmit(page, 'organizer@localloop.test');

  await page.waitForURL((url) => !url.pathname.startsWith('/organizer/login'), {
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/organizer/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Organizer');
});

test('L: admin entrance rejects organizers but admits the admin', async ({ page }) => {
  await page.goto('/admin/login');
  await expect(page.getByText('Admin entrance')).toBeVisible();

  await fillAndSubmit(page, 'organizer@localloop.test');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);

  await fillAndSubmit(page, 'admin@localloop.test');
  await page.waitForURL((url) => !url.pathname.startsWith('/admin/login'), { timeout: 45_000 });
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Admin overview');
});

test('L: the customer entrance routes each role to its own dashboard', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('Welcome back')).toBeVisible();
  // Cross-links to the other two entrances.
  await expect(page.locator('a[href="/organizer/login"]')).toBeVisible();
  await expect(page.locator('a[href="/admin/login"]')).toBeVisible();

  await fillAndSubmit(page, 'admin@localloop.test');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 45_000 });
  await expect(page).toHaveURL(/\/admin/);
});
