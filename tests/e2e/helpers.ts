import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type { Page } from '@playwright/test';

/** Shared helpers for the A–K e2e suite (DB fixtures + UI auth). */

export const DEMO_PASSWORD = 'Password123!';

function loadDatabaseUrl(): string {
  const envPath = path.join(__dirname, '..', '..', '.env');
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  }
  throw new Error('DATABASE_URL not found in .env');
}

let pool: Pool | null = null;

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (!pool) pool = new Pool({ connectionString: loadDatabaseUrl(), max: 2 });
  const res = await pool.query(sql, params);
  return res.rows as T[];
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

/** Sign in through the real login form; resolves once we leave /login. */
export async function signIn(page: Page, email: string, password = DEMO_PASSWORD): Promise<void> {
  await page.goto('/login');
  // Let the client bundle hydrate so the submit handler (not a native GET
  // form post) handles the click.
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  try {
    // 45s: the dev server (Turbopack, cold pages, Windows/OneDrive IO) can
    // stall a sign-in past 20s under load; the predicate — and the failure
    // below — are unchanged, only the wait window is generous.
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 45_000 });
  } catch {
    const alerts = await page.getByRole('alert').allInnerTexts().catch(() => []);
    throw new Error(
      `signIn() stayed on /login (url=${page.url()}, alerts=${JSON.stringify(alerts)})`,
    );
  }
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

/**
 * Pick a published event that is genuinely bookable right now
 * (active ticket, inside its sales window, with remaining stock).
 */
export async function pickBookableEvent(): Promise<{ slug: string; title: string }> {
  const rows = await query<{ slug: string; title: string }>(
    `SELECT e.slug, e.title
       FROM "Event" e
       JOIN "TicketType" tt ON tt."eventId" = e.id
      WHERE e.status = 'PUBLISHED'
        AND tt."isActive" = true
        AND tt."totalInventory" - tt."soldCount" - tt."reservedCount" > 0
        AND now() BETWEEN tt."salesStartAt" AND tt."salesEndAt"
        AND e."startAt" > now()
      ORDER BY e."startAt" ASC
      LIMIT 1`,
  );
  if (!rows[0]) throw new Error('No bookable event found in seed data.');
  return rows[0];
}

/** Find an ISSUED ticket on a published event, with its owner + organizer. */
export async function pickIssuedTicket(): Promise<{
  ticketCode: string;
  slug: string;
  ownerEmail: string;
  organizerEmail: string;
}> {
  const rows = await query<{
    ticketCode: string;
    slug: string;
    ownerEmail: string;
    organizerEmail: string;
  }>(
    `SELECT t."ticketCode", e.slug,
            ou.email AS "ownerEmail", og.email AS "organizerEmail"
       FROM "Ticket" t
       JOIN "BookingItem" bi ON bi.id = t."bookingItemId"
       JOIN "Booking" b      ON b.id = bi."bookingId"
       JOIN "Event" e        ON e.id = b."eventId"
       JOIN "User" ou        ON ou.id = b."userId"
       JOIN "User" og        ON og.id = e."organizerId"
      WHERE t.status = 'ISSUED'
        AND e.status = 'PUBLISHED'
        AND b."userId" IS NOT NULL
      ORDER BY t."ticketCode" ASC
      LIMIT 1`,
  );
  if (!rows[0]) throw new Error('No ISSUED ticket found in seed data.');
  return rows[0];
}

/** Restore a ticket the check-in test consumed (keeps seed data repeatable). */
export async function restoreTicket(ticketCode: string): Promise<void> {
  await query(
    `UPDATE "Ticket"
        SET status = 'ISSUED', "checkedInAt" = NULL, "checkedInById" = NULL
      WHERE "ticketCode" = $1`,
    [ticketCode],
  );
}
