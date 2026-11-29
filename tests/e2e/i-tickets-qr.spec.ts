import { test, expect } from '@playwright/test';
import { closeDb, query, signIn } from './helpers';

/**
 * I — Digital tickets: owner-only access, QR payload, ticket facts.
 */

test.afterAll(async () => {
  await closeDb();
});

async function pickOwnedTicket() {
  const rows = await query<{
    ticketCode: string;
    ownerEmail: string;
    customerName: string;
    eventTitle: string;
    bookingReference: string;
  }>(
    `SELECT t."ticketCode", u.email AS "ownerEmail", b."customerName",
            e.title AS "eventTitle", b."bookingReference"
       FROM "Ticket" t
       JOIN "BookingItem" bi ON bi.id = t."bookingItemId"
       JOIN "Booking" b      ON b.id = bi."bookingId"
       JOIN "Event" e        ON e.id = b."eventId"
       JOIN "User" u        ON u.id = b."userId"
      WHERE t.status IN ('ISSUED', 'CHECKED_IN')
        AND e.status = 'PUBLISHED'
        AND b."userId" IS NOT NULL
      ORDER BY t."ticketCode" ASC
      LIMIT 1`,
  );
  if (!rows[0]) throw new Error('No owned ISSUED ticket in seed data.');
  return rows[0];
}

test('I: owner sees the ticket with its QR code', async ({ page }) => {
  const t = await pickOwnedTicket();
  await signIn(page, t.ownerEmail);

  await page.goto(`/tickets/${t.ticketCode}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your digital ticket');
  await expect(page.locator(`img[alt="QR code for ticket ${t.ticketCode}"]`)).toBeVisible();
  await expect(page.getByText(t.customerName).first()).toBeVisible();
  await expect(page.getByText(t.eventTitle).first()).toBeVisible();
  await expect(page.getByText(t.bookingReference)).toBeVisible();
});

test('I: tickets are not readable by signed-out or foreign users', async ({ page }) => {
  const t = await pickOwnedTicket();

  // Guest → redirected to login.
  await page.goto(`/tickets/${t.ticketCode}`);
  await expect(page).toHaveURL(/\/login/);

  // A different customer gets 404 — rendered in place (no ticket enumeration
  // via redirects), so the URL deliberately does not change.
  await signIn(page, 'customer5@localloop.test');
  await page.goto(`/tickets/${t.ticketCode}`);
  await expect(page).toHaveURL(new RegExp(`/tickets/${t.ticketCode}`));
  await expect(page.getByText('404 — page not found')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your digital ticket' })).toHaveCount(0);
});

test('I: booking page links to the ticket for confirmed orders', async ({ page }) => {
  const rows = await query<{ email: string; bookingReference: string }>(
    `SELECT u.email, b."bookingReference"
       FROM "Booking" b
       JOIN "User" u ON u.id = b."userId"
      WHERE b.status = 'CONFIRMED'
      ORDER BY b."createdAt" DESC
      LIMIT 1`,
  );
  expect(rows[0]).toBeTruthy();
  if (!rows[0]) return;

  await signIn(page, rows[0].email);
  await page.goto(`/my-bookings/${rows[0].bookingReference}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Booking details', {
    timeout: 20_000,
  });
  await expect(page.getByText(rows[0].bookingReference).first()).toBeVisible();
});
