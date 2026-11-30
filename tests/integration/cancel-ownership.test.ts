import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { cancelBooking } from '@/modules/bookings/cancel';
import { AuthorizationError } from '@/lib/permissions';
import {
  cleanupIntegrationRows,
  makeConfirmedBooking,
  makeEvent,
  makeHeldBooking,
  makeTicketType,
  makeUser,
} from './helpers';

/**
 * Regression suite for "any signed-in user can cancel anyone's booking":
 * ownership and reference are enforced INSIDE the transaction, under the row
 * lock, before any inventory or refund is touched.
 */
describe('cancelBooking authorization', () => {
  beforeAll(cleanupIntegrationRows);
  afterAll(cleanupIntegrationRows);

  it('rejects a non-owner holding the correct booking id and reference', async () => {
    const owner = await makeUser('CUSTOMER');
    const stranger = await makeUser('CUSTOMER');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 2,
      userId: owner.id,
    });

    await expect(
      cancelBooking({
        bookingId: booking.id,
        reason: 'not my booking',
        expectedReference: booking.bookingReference,
        actor: { id: stranger.id, role: 'CUSTOMER' },
      }),
    ).rejects.toThrow(AuthorizationError);

    const after = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({
      where: { id: ticketType.id },
      select: { soldCount: true },
    });
    const succeeded = await prisma.payment.count({
      where: { bookingId: booking.id, status: 'SUCCEEDED' },
    });

    expect(after.status).toBe('CONFIRMED');
    expect(stock.soldCount).toBe(2);
    expect(succeeded).toBe(1);
  });

  it('rejects the owner when the booking reference does not match', async () => {
    const owner = await makeUser('CUSTOMER');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 1,
      userId: owner.id,
    });

    await expect(
      cancelBooking({
        bookingId: booking.id,
        reason: 'wrong reference',
        expectedReference: 'LL-DEADBEAF',
        actor: { id: owner.id, role: 'CUSTOMER' },
      }),
    ).rejects.toThrow(/does not match/i);

    const after = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: { status: true },
    });
    expect(after.status).toBe('CONFIRMED');
  });

  it('lets the owner cancel: inventory returns, tickets cancel, payment refunds', async () => {
    const owner = await makeUser('CUSTOMER');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 3,
      userId: owner.id,
    });

    const result = await cancelBooking({
      bookingId: booking.id,
      reason: 'changed my mind',
      expectedReference: booking.bookingReference,
      actor: { id: owner.id, role: 'CUSTOMER' },
      actorId: owner.id,
    });

    expect(result.ticketsCancelled).toBe(3);
    expect(result.refundedMinor).toBeGreaterThan(0);

    const after = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({
      where: { id: ticketType.id },
      select: { soldCount: true },
    });
    const payment = await prisma.payment.findFirstOrThrow({
      where: { bookingId: booking.id },
      select: { status: true },
    });
    const tickets = await prisma.ticket.count({
      where: { bookingItem: { bookingId: booking.id }, status: 'CANCELLED' },
    });

    expect(after.status).toBe('CANCELLED');
    expect(stock.soldCount).toBe(0);
    expect(payment.status).toBe('REFUNDED');
    expect(tickets).toBe(3);
  });

  it('allows an admin to cancel another user’s booking', async () => {
    const owner = await makeUser('CUSTOMER');
    const admin = await makeUser('ADMIN');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 1,
      userId: owner.id,
    });

    const result = await cancelBooking({
      bookingId: booking.id,
      reason: 'admin intervention',
      expectedReference: booking.bookingReference,
      actor: { id: admin.id, role: 'ADMIN' },
      actorId: admin.id,
    });
    expect(result.ticketsCancelled).toBe(1);
  });

  it('returns a held booking’s reserved inventory when force-cancelled', async () => {
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 4,
    });

    const held = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(held.reservedCount).toBe(4);

    await cancelBooking({
      bookingId: booking.id,
      reason: 'event cancelled by admin',
      actorId: (await makeUser('ADMIN')).id,
      force: true,
    });

    const after = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });

    expect(after.status).toBe('CANCELLED');
    expect(stock.reservedCount).toBe(0);
    expect(stock.soldCount).toBe(0);
  });
});
