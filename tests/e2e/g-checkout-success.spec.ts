import { test, expect } from '@playwright/test';
import { closeDb, pickBookableEvent, signIn } from './helpers';

/**
 * G — Happy-path booking: select tickets → reserve → simulated payment succeeds
 * → tickets issued → booking visible in My bookings as Confirmed.
 */

test.afterAll(async () => {
  await closeDb();
});

test('G: customer books tickets and pays successfully', async ({ page }) => {
  const event = await pickBookableEvent();
  const email = 'customer1@localloop.test';

  await signIn(page, email);
  await page.goto(`/checkout/${event.slug}`);
  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();

  // Step 1 — pick a quantity for the first available ticket type.
  const increase = page.getByRole('button', { name: /Increase quantity/i }).first();
  await expect(increase).toBeEnabled();
  await increase.click();

  await page.locator('#customerName').fill('E2E Booking Tester');
  await page.locator('#customerEmail').fill(email);
  await page.locator('#acceptTerms').check();
  await page.getByRole('button', { name: 'Reserve tickets' }).click();

  // Step 2 — payment step with the server-computed hold reference.
  // CardTitle renders as a div, so match on text rather than a heading role.
  await expect(page.getByText('Complete simulated payment')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Booking LL-/)).toBeVisible();
  // Simulated gateway — no card fields exist anywhere on this screen.
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByText('no real money is charged', { exact: false }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Pay successfully' }).click();

  // Success page with reference + issued tickets.
  await page.waitForURL('**/checkout/success**', { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: "You're going!" })).toBeVisible();
  const refText = await page.getByText(/Booking reference:/).innerText();
  expect(refText).toMatch(/LL-[A-Z0-9]+/);

  // The booking shows up as Confirmed in My bookings.
  await page.goto('/my-bookings');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('My bookings');
  await expect(page.getByRole('link', { name: /Details/ }).first()).toBeVisible();
  await expect(page.getByText('Confirmed').first()).toBeVisible();
});

test('G: booking detail shows the transparent fee breakdown', async ({ page }) => {
  await signIn(page, 'customer2@localloop.test');
  await page.goto('/my-bookings');
  const details = page.getByRole('link', { name: /Details/ }).first();
  await expect(details).toBeVisible();
  await details.click();
  await page.waitForURL((url) => /\/my-bookings\/.+/.test(url.pathname), { timeout: 20_000 });

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Booking details', {
    timeout: 20_000,
  });
  await expect(page.getByText('Subtotal')).toBeVisible();
  await expect(page.getByText('Booking fee').or(page.getByText('Fee')).first()).toBeVisible();
  await expect(page.getByText('Tax')).toBeVisible();
  await expect(page.getByText('Total paid')).toBeVisible();
});
