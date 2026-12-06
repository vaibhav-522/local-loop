import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Server actions reach for Next's request cache and session helpers — neither
// exists in a plain Node test, so they are replaced by a controllable session.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ getSessionUser: vi.fn() }));

import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { moderateEventAction } from '@/modules/admin/actions';
import {
  cleanupIntegrationRows,
  makeCategory,
  makeConfirmedBooking,
  makeEvent,
  makeHeldBooking,
  makeTicketType,
  makeUser,
} from './helpers';

const mockedGetSessionUser = vi.mocked(getSessionUser);

/**
 * Review round 3 — moderation ordering and decision guards:
 *  - the status flip happens FIRST (then refunds, then hold release), so no
 *    payment can confirm into the gap and no refund precedes a failed flip;
 *  - UNPUBLISH releases outstanding holds (they can never convert);
 *  - REJECT refuses to bulk-refund a previously-live event's attendees;
 *  - CANCEL refunds confirmed bookings and expires holds end-to-end.
 */
describe('admin moderation ordering', () => {
  beforeAll(cleanupIntegrationRows);
  afterAll(cleanupIntegrationRows);

  async function asAdmin() {
    const admin = await makeUser('ADMIN');
    mockedGetSessionUser.mockResolvedValue({
      id: admin.id,
      role: 'ADMIN',
      name: admin.name,
    });
    return admin;
  }

  it('UNPUBLISH returns outstanding holds to inventory', async () => {
    await asAdmin();
    const category = await makeCategory();
    const event = await makeEvent({ categoryId: category.id, status: 'PUBLISHED' });
    const ticket = await makeTicketType(event.id, { totalInventory: 10 });
    const held = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticket.id,
      quantity: 2,
    });
    const reservedAfterHold = (
      await prisma.ticketType.findUniqueOrThrow({ where: { id: ticket.id } })
    ).reservedCount;
    expect(reservedAfterHold).toBe(2);

    const result = await moderateEventAction(event.id, {
      decision: 'UNPUBLISH',
      reason: 'Content needs another look',
    });

    expect(result.ok).toBe(true);
    const [eventAfter, bookingAfter, ticketAfter] = await Promise.all([
      prisma.event.findUniqueOrThrow({ where: { id: event.id } }),
      prisma.booking.findUniqueOrThrow({ where: { id: held.id } }),
      prisma.ticketType.findUniqueOrThrow({ where: { id: ticket.id } }),
    ]);
    expect(eventAfter.status).toBe('UNPUBLISHED');
    expect(bookingAfter.status).toBe('EXPIRED');
    // The hold's stock is back on the shelf (floor is zero, no drift).
    expect(ticketAfter.reservedCount).toBe(0);
    // No refund leg for UNPUBLISH — confirmed bookings stay intact.
    expect(result.bookingsCancelled).toBe(0);
  });

  it('REJECT refuses to wipe the attendees of a previously-live event', async () => {
    await asAdmin();
    const category = await makeCategory();
    // A live edit puts a published event back into SUBMITTED with its
    // confirmed bookings intact — REJECT must not refund them all.
    const event = await makeEvent({ categoryId: category.id, status: 'SUBMITTED' });
    const ticket = await makeTicketType(event.id);
    const booking = await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticket.id,
      quantity: 2,
    });

    const result = await moderateEventAction(event.id, {
      decision: 'REJECT',
      reason: 'Homepage copy is wrong',
    });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/confirmed booking/i);

    const [eventAfter, bookingAfter] = await Promise.all([
      prisma.event.findUniqueOrThrow({ where: { id: event.id } }),
      prisma.booking.findUniqueOrThrow({ where: { id: booking.id } }),
    ]);
    expect(eventAfter.status).toBe('SUBMITTED');
    expect(bookingAfter.status).toBe('CONFIRMED');
  });

  it('CANCEL flips first, then refunds and expires holds', async () => {
    await asAdmin();
    const category = await makeCategory();
    const event = await makeEvent({ categoryId: category.id, status: 'SUBMITTED' });
    const ticket = await makeTicketType(event.id, { totalInventory: 10 });
    const confirmed = await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticket.id,
      quantity: 3,
    });
    const held = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticket.id,
      quantity: 2,
    });

    const result = await moderateEventAction(event.id, {
      decision: 'CANCEL',
      reason: 'Venue fell through',
    });

    expect(result.ok).toBe(true);
    expect(result.bookingsCancelled).toBe(1);

    const [eventAfter, confirmedAfter, heldAfter, ticketAfter] = await Promise.all([
      prisma.event.findUniqueOrThrow({ where: { id: event.id } }),
      prisma.booking.findUniqueOrThrow({ where: { id: confirmed.id } }),
      prisma.booking.findUniqueOrThrow({ where: { id: held.id } }),
      prisma.ticketType.findUniqueOrThrow({ where: { id: ticket.id } }),
    ]);
    expect(eventAfter.status).toBe('CANCELLED');
    // Refunded: booking cancelled, its payment refunded, its tickets voided.
    expect(confirmedAfter.status).toBe('CANCELLED');
    expect(
      (await prisma.payment.findFirstOrThrow({ where: { bookingId: confirmed.id } })).status,
    ).toBe('REFUNDED');
    expect(
      await prisma.ticket.count({ where: { bookingItem: { bookingId: confirmed.id } } }),
    ).toBe(3);
    expect(
      await prisma.ticket.count({
        where: { bookingItem: { bookingId: confirmed.id }, status: 'CANCELLED' },
      }),
    ).toBe(3);
    // Outstanding checkout hold is dead and its stock returned.
    expect(heldAfter.status).toBe('EXPIRED');
    // 3 sold returned + 2 reserved returned → zero usage left behind.
    expect(ticketAfter.soldCount).toBe(0);
    expect(ticketAfter.reservedCount).toBe(0);
  });
});
