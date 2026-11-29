import { test, expect } from '@playwright/test';
import { closeDb, pickBookableEvent, signIn } from './helpers';

/**
 * H — Failed payment path: the hold is released, no tickets are issued,
 * the booking lands in a terminal failure state visible to the customer.
 */

test.afterAll(async () => {
  await closeDb();
});

test('H: simulated payment failure ends on the failure page', async ({ page }) => {
  const event = await pickBookableEvent();
  const email = 'customer3@localloop.test';

  await signIn(page, email);
  await page.goto(`/checkout/${event.slug}`);

  await page.getByRole('button', { name: /Increase quantity/i }).first().click();
  await page.locator('#customerName').fill('E2E Failure Tester');
  await page.locator('#customerEmail').fill(email);
  await page.locator('#acceptTerms').check();
  await page.getByRole('button', { name: 'Reserve tickets' }).click();

  // CardTitle renders as a div — match on text rather than a heading role.
  await expect(page.getByText('Complete simulated payment')).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Simulate failure' }).click();

  await page.waitForURL('**/checkout/failed**', { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Payment not completed' })).toBeVisible();
  await expect(page.getByText(/Booking reference:/)).toBeVisible();

  // No ticket links are offered from the failure page.
  await expect(page.getByRole('link', { name: 'View ticket' })).toHaveCount(0);

  // The customer sees the failed booking rather than a phantom confirmation.
  await page.goto('/my-bookings');
  await expect(page.getByText('Failed').first()).toBeVisible();
});

test('H: cancelling the payment leaves the order cancellable, not confirmed', async ({ page }) => {
  const event = await pickBookableEvent();
  const email = 'customer4@localloop.test';

  await signIn(page, email);
  await page.goto(`/checkout/${event.slug}`);

  await page.getByRole('button', { name: /Increase quantity/i }).first().click();
  await page.locator('#customerName').fill('E2E Cancel Tester');
  await page.locator('#customerEmail').fill(email);
  await page.locator('#acceptTerms').check();
  await page.getByRole('button', { name: 'Reserve tickets' }).click();

  // CardTitle renders as a div — match on text rather than a heading role.
  await expect(page.getByText('Complete simulated payment')).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Cancel payment' }).click();

  await page.waitForURL('**/checkout/failed**', { timeout: 30_000 });
  await page.goto('/my-bookings');
  // This cancelled order is reported as Cancelled, never Confirmed.
  await expect(page.getByText('Cancelled').first()).toBeVisible();
});
