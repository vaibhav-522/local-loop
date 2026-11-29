import { test, expect } from '@playwright/test';
import { closeDb, pickIssuedTicket, restoreTicket, signIn } from './helpers';

/**
 * J — Organizer dashboard + exactly-once check-in at the door.
 */

test.afterAll(async () => {
  await closeDb();
});

test('J: organizer dashboard and bookings pages render', async ({ page }) => {
  await signIn(page, 'organizer@localloop.test');
  // signIn() lands on the public homepage — open the dashboard explicitly.
  await page.goto('/organizer');

  await expect(page.getByRole('link', { name: /New event/ }).first()).toBeVisible({
    timeout: 15_000,
  });
  await page.goto('/organizer/events');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('My events');

  await page.goto('/organizer/bookings');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bookings');
});

test('J: check-in is exactly-once — second scan reports already checked in', async ({ page }) => {
  const t = await pickIssuedTicket();
  await signIn(page, t.organizerEmail);

  try {
    await page.goto('/organizer/check-in');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ticket check-in');

    await page.locator('#event').selectOption(t.slug);
    await page.locator('#ticketCode').fill(t.ticketCode);
    await page.getByRole('button', { name: 'Check in', exact: true }).click();

    // First scan succeeds and names the attendee.
    await expect(page.getByRole('status').filter({ hasText: 'Checked in' })).toBeVisible({
      timeout: 15_000,
    });

    // Second scan of the same code must NOT report a fresh check-in.
    await page.locator('#ticketCode').fill(t.ticketCode);
    await page.getByRole('button', { name: 'Check in', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Already checked in' }),
    ).toBeVisible({ timeout: 15_000 });

    // Unknown code is rejected cleanly.
    await page.locator('#ticketCode').fill('LL-DOESNOTEXIST99');
    await page.getByRole('button', { name: 'Check in', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: /not found/i })).toBeVisible({
      timeout: 15_000,
    });
  } finally {
    // Keep seed data repeatable for the next run.
    await restoreTicket(t.ticketCode);
  }
});

test('J: another organizer cannot check in someone else\'s ticket', async ({ page }) => {
  const t = await pickIssuedTicket();
  // organizer@ owns events on monsoon-music-fest; pick the other demo organizer.
  const other = t.organizerEmail === 'organizer@localloop.test'
    ? 'organizer2@localloop.test'
    : 'organizer@localloop.test';

  await signIn(page, other);
  try {
    await page.goto('/organizer/check-in');
    // Only the owning organizer's events appear in the dropdown.
    const options = await page.locator('#event option').evaluateAll((els) =>
      els.map((e) => (e as HTMLOptionElement).value),
    );
    expect(options).not.toContain(t.slug);
  } finally {
    await restoreTicket(t.ticketCode);
  }
});
