import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { createBooking } from '@/modules/bookings/reservation';
import { releaseExpiredHolds, releaseHoldsForEvent } from '@/modules/bookings/release-expired-holds';
import {
  cleanupIntegrationRows,
  makeEvent,
  makeHeldBooking,
  makeTicketType,
  makeUser,
  uniqueKey,
} from './helpers';

/**
 * Regression suite for "abandoned checkouts lock inventory forever".
 * The sweep runs inside createBooking (under the TicketType row locks) and
 * from the `npm run release:holds` entry point.
 */
describe('expired checkout holds', () => {
  beforeAll(cleanupIntegrationRows);
  afterAll(cleanupIntegrationRows);

  it('releases a stale hold before stock is checked during a new checkout', async () => {
    const user = await makeUser('CUSTOMER');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 5, maxPerOrder: 5 });

    // 4 of 5 units are locked by a checkout abandoned an hour ago.
    const stale = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 4,
      userId: user.id,
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    const before = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(before.reservedCount).toBe(4);

    // Without the in-transaction sweep this fails with INSUFFICIENT_STOCK
    // (5 total - 4 held = 1 available < 2 requested).
    const result = await createBooking({
      eventSlug: event.slug,
      selections: [{ ticketTypeId: ticketType.id, quantity: 2 }],
      customerName: 'Integration Tester',
      customerEmail: 'it-sweep@integration.test',
      user: { id: user.id, role: 'CUSTOMER' },
      idempotencyKey: uniqueKey('sweep'),
    });
    expect(result.bookingId).toBeTruthy();

    const staleAfter = await prisma.booking.findUniqueOrThrow({
      where: { id: stale.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });

    expect(staleAfter.status).toBe('EXPIRED');
    expect(stock.reservedCount).toBe(2); // only the new hold remains
  });

  it('the standalone sweep expires stale holds and is idempotent', async () => {
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 5 });
    const stale = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 3,
      expiresAt: new Date(Date.now() - 5 * 60 * 1000),
    });

    const first = await releaseExpiredHolds();
    expect(first.released).toBeGreaterThanOrEqual(1);

    const status = await prisma.booking.findUniqueOrThrow({
      where: { id: stale.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(status.status).toBe('EXPIRED');
    expect(stock.reservedCount).toBe(0);

    // Nothing left to release — a second run must not decrement stock again.
    const second = await releaseExpiredHolds();
    expect(second.released).toBe(0);
    const stockAgain = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(stockAgain.reservedCount).toBe(0);
  });

  it('keeps a still-valid hold untouched', async () => {
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 5 });
    const live = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 2,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const result = await releaseExpiredHolds();

    const status = await prisma.booking.findUniqueOrThrow({
      where: { id: live.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(status.status).toBe('PENDING');
    expect(stock.reservedCount).toBe(2);
    expect(result.released).toBeGreaterThanOrEqual(0);
  });

  it('releaseHoldsForEvent returns stock for holds on a cancelled event', async () => {
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 5 });
    const held = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 3,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const released = await releaseHoldsForEvent(event.id, 'Event cancelled');
    expect(released).toBe(1);

    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: held.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(booking.status).toBe('EXPIRED');
    expect(stock.reservedCount).toBe(0);

    // The release must be safe to re-run: nothing left to release.
    const again = await releaseHoldsForEvent(event.id, 'Event cancelled');
    expect(again).toBe(0);
  });
});
