import { test, expect } from '@playwright/test';
import { closeDb } from './helpers';

/**
 * B — Discovery: keyword search, empty states and category/city pages.
 */

test.afterAll(async () => {
  await closeDb();
});

test('B: keyword search narrows the results', async ({ page }) => {
  await page.goto('/events');
  const search = page.getByPlaceholder('Title, venue, city…');
  await search.fill('music');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/q=music/);
  // Either real results or the explicit empty state — never a broken page.
  const results = page.locator('a[href^="/events/"]');
  const empty = page.getByText('No events match these filters');
  await expect(results.first().or(empty).first()).toBeVisible();
});

test('B: a nonsense query shows the empty state with a recovery path', async ({ page }) => {
  await page.goto('/events');
  await page.getByPlaceholder('Title, venue, city…').fill('zzzznotarealeventq');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('No events match these filters')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Clear filters and browse all' })).toBeVisible();
});

test('B: category page lists that category\'s events', async ({ page }) => {
  await page.goto('/categories/live-music');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  // Published live-music events exist in seed data and link to detail pages.
  await expect(page.locator('a[href^="/events/"]').first()).toBeVisible();
});

test('B: city page lists local events', async ({ page }) => {
  await page.goto('/cities/pune');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.locator('a[href^="/events/"]').first()).toBeVisible();
});

test('B: dedicated search route works', async ({ page }) => {
  await page.goto('/search?q=food');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});
