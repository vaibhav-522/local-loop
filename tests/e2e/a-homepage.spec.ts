import { test, expect } from '@playwright/test';
import { closeDb } from './helpers';

/**
 * A — Public discovery surfaces render for guests.
 * Homepage, event listing, category and city pages must all return real content.
 */

test.afterAll(async () => {
  await closeDb();
});

test('A: homepage shows hero, featured events and discovery links', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Ticket Booking/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Discover local events with Ticket Booking',
  );
  // Featured events render as links into the detail page.
  await expect(page.locator('a[href^="/events/"]').first()).toBeVisible();
});

test('A: event listing page renders with the filter panel', async ({ page }) => {
  await page.goto('/events');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Discover events');
  await expect(page.locator('form[aria-label="Filter events"]')).toBeVisible();
  await expect(page.locator('a[href^="/events/"]').first()).toBeVisible();
});

test('A: category and city landing pages render', async ({ page }) => {
  await page.goto('/categories');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Categories');

  await page.goto('/cities');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cities');

  await page.goto('/cities/pune');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});
