import { test, expect } from '@playwright/test';
import { closeDb, signIn } from './helpers';

/**
 * K — Admin dashboard + authorization boundaries.
 * Dashboard data must never reach unauthorized sessions (page-level guards).
 */

test.afterAll(async () => {
  await closeDb();
});

test('K: admin reaches the full dashboard surface', async ({ page }) => {
  await signIn(page, 'admin@localloop.test');

  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Admin overview');

  await page.goto('/admin/moderation');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Event moderation');

  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Users');
  await expect(page.getByText('admin@localloop.test')).toBeVisible();

  await page.goto('/admin/settings');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Platform settings');

  await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Audit log');
});

test('K: admin export endpoint rejects unauthenticated requests', async ({ request }) => {
  const res = await request.get('/admin/export');
  expect([401, 403, 307, 302]).toContain(res.status());
  if (res.status() === 200) {
    // If it ever returns 200, it must not contain booking data.
    expect(await res.text()).not.toContain('customer1@localloop.test');
  }
});

test('K: a customer is denied the admin dashboard', async ({ page }) => {
  await signIn(page, 'customer1@localloop.test');

  await page.goto('/admin');
  // Signed-in users with the wrong role are sent home (not to /login).
  await expect(page).toHaveURL((url) => url.pathname === '/', { timeout: 15_000 });
  // No admin data was rendered for the denied session.
  await expect(page.getByText('Admin overview')).toHaveCount(0);
  await expect(page.getByText('Simulated revenue')).toHaveCount(0);
});

test('K: a customer is denied the organizer dashboard', async ({ page }) => {
  await signIn(page, 'customer2@localloop.test');
  await page.goto('/organizer');
  await expect(page).toHaveURL((url) => url.pathname === '/', { timeout: 15_000 });
  await expect(page.getByText('Organizer overview')).toHaveCount(0);
});

test('K: guests are bounced from every protected area', async ({ page }) => {
  for (const url of ['/admin', '/admin/users', '/organizer', '/my-bookings', '/profile']) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  }
});

test('K: an organizer cannot use admin-only actions', async ({ page }) => {
  await signIn(page, 'organizer@localloop.test');
  await page.goto('/admin/moderation');
  // Signed-in non-admins are redirected home; guests would go to /login.
  await expect(page).toHaveURL((url) => url.pathname === '/', { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Event moderation' })).toHaveCount(0);
});
