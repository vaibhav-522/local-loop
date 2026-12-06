import { prisma } from '@/lib/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { isHoldActive, type BookingStatus } from '@/modules/bookings/state-machine';

/**
 * Release inventory holds whose booking expired (spec §10).
 *
 * Two entry points, both safe to run repeatedly:
 *  - `releaseExpiredHoldsTx(tx, …)` — runs inside an EXISTING transaction.
 *    createBooking() calls it (scoped to the TicketType rows it already holds
 *    locks on) so a stale hold can never keep stock away from a new order.
 *  - `releaseExpiredHolds()` — standalone sweep for cron/scheduler, one
 *    transaction per booking so locks stay short.
 *
 * Only PENDING/AWAITING_PAYMENT holds past `expiresAt` are released; the status
 * flip is conditional, so a concurrent payment/cancel that won the race stops
 * us from decrementing reservedCount a second time.
 */

export interface SweepOptions {
  now?: Date;
  /** Limit to a single booking (used by the standalone sweep). */
  bookingId?: string;
  /** Limit to holds on these ticket types (used while they are row-locked). */
  ticketTypeIds?: string[];
}

interface HeldBooking {
  id: string;
  expiresAt: Date | null;
  status: 'PENDING' | 'AWAITING_PAYMENT';
  items: { ticketTypeId: string; quantity: number }[];
}

function expiredFilter(now: Date, options: SweepOptions) {
  const statuses: BookingStatus[] = ['PENDING', 'AWAITING_PAYMENT'];
  return {
    status: { in: statuses },
    expiresAt: { not: null, lt: now },
    ...(options.bookingId ? { id: options.bookingId } : {}),
    ...(options.ticketTypeIds && options.ticketTypeIds.length > 0
      ? { items: { some: { ticketTypeId: { in: options.ticketTypeIds } } } }
      : {}),
  };
}

/** Release every expired hold visible inside `tx`. Returns the count released. */
export async function releaseExpiredHoldsTx(
  tx: Prisma.TransactionClient,
  options: SweepOptions = {},
): Promise<number> {
  const now = options.now ?? new Date();

  const held = await tx.booking.findMany({
    where: expiredFilter(now, options),
    select: {
      id: true,
      expiresAt: true,
      status: true,
      items: { select: { ticketTypeId: true, quantity: true } },
    },
  });

  let released = 0;
  for (const booking of held as HeldBooking[]) {
    if (!booking.expiresAt) continue;
    if (isHoldActive(booking.status, booking.expiresAt, now)) continue;

    // Lock order matches the payment/cancel/create flows: TicketType rows
    // (sorted) BEFORE the Booking row. Flipping the booking first would
    // invert against a payment that already holds these ticket rows and is
    // waiting on the booking — a classic 40P01 deadlock. (In the createBooking
    // path these rows are usually already locked by the caller; re-selecting
    // them in the same transaction is a no-op.)
    const typeIds = [...new Set(booking.items.map((i) => i.ticketTypeId))].sort();
    if (typeIds.length > 0) {
      await tx.$queryRawUnsafe(
        `SELECT id FROM "TicketType" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`,
        typeIds,
      );
    }

    // Conditional flip: exactly one caller wins, everyone else sees 0 rows.
    const flipped = await tx.booking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: { status: 'EXPIRED' },
    });
    if (flipped.count === 0) continue;

    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        previousStatus: booking.status,
        newStatus: 'EXPIRED',
        reason: 'Checkout hold expired',
      },
    });

    for (const item of booking.items) {
      // Floor at zero — a hold released twice can never drive stock negative.
      await tx.$executeRawUnsafe(
        'UPDATE "TicketType" SET "reservedCount" = GREATEST("reservedCount" - $1::int, 0) WHERE id = $2',
        item.quantity,
        item.ticketTypeId,
      );
    }
    released += 1;
  }

  return released;
}

/**
 * Standalone sweep — run from cron/scheduler (`npm run release:holds`).
 * Safe to run repeatedly and concurrently.
 */
export async function releaseExpiredHolds(now: Date = new Date()): Promise<{ released: number }> {
  const candidates = await prisma.booking.findMany({
    where: expiredFilter(now, {}),
    select: { id: true },
  });

  let released = 0;
  for (const candidate of candidates) {
    released += await prisma.$transaction(
      (tx) => releaseExpiredHoldsTx(tx, { now, bookingId: candidate.id }),
      { timeout: 15_000 },
    );
  }

  return { released };
}

/**
 * Release every checkout hold belonging to a single event — used when the
 * platform cancels or unpublishes an event (holds on such events are dead by
 * definition, even if their expiry is still in the future).
 * Marks PENDING/AWAITING_PAYMENT holds EXPIRED and returns the reserved units.
 * Each hold release runs in its own transaction (conditional flip + history +
 * stock return), mirroring the per-booking transactions used by releaseExpiredHoldsTx / the
 * standalone sweep, so a mid-loop failure can never leave a flipped booking
 * whose reserved stock was never returned.
 */
export async function releaseHoldsForEvent(eventId: string, reason = 'Event cancelled'): Promise<number> {
  const held = await prisma.booking.findMany({
    where: { eventId, status: { in: ['PENDING', 'AWAITING_PAYMENT'] } },
    select: {
      id: true,
      status: true,
      items: { select: { ticketTypeId: true, quantity: true } },
    },
  });

  let released = 0;
  for (const booking of held) {
    // One transaction per hold release — the conditional flip, the history
    // write and the stock return either fully apply or roll back together.
    // Mirrors the per-booking transactions used by releaseExpiredHoldsTx / the
    // standalone sweep, so a mid-loop failure can never leave a flipped booking
    // whose reserved stock was never returned.
    let flippedNow = false;
    await prisma.$transaction(async (tx) => {
      // Lock order: TicketType rows (sorted) BEFORE the Booking row — same
      // order payment/cancel/create use — so this sweep can never deadlock
      // against a payment or cancellation on the same booking.
      const typeIds = [...new Set(booking.items.map((i) => i.ticketTypeId))].sort();
      if (typeIds.length > 0) {
        await tx.$queryRawUnsafe(
          `SELECT id FROM "TicketType" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`,
          typeIds,
        );
      }
      const flipped = await tx.booking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: { status: 'EXPIRED' },
      });
      if (flipped.count === 0) return;
      flippedNow = true;
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          previousStatus: booking.status,
          newStatus: 'EXPIRED',
          reason,
        },
      });
      for (const item of booking.items) {
        await tx.$executeRawUnsafe(
          'UPDATE "TicketType" SET "reservedCount" = GREATEST("reservedCount" - $1::int, 0) WHERE id = $2',
          item.quantity,
          item.ticketTypeId,
        );
      }
    });
    if (flippedNow) released += 1;
  }

  return released;
}
