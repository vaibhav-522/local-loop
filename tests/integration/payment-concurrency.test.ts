import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { createBooking } from '@/modules/bookings/reservation';
import { confirmSimulatedPayment } from '@/modules/bookings/payment';
import {
  cleanupIntegrationRows,
  makeEvent,
  makeHeldBooking,
  makeTicketType,
  makeUser,
  uniqueKey,
} from './helpers';

/**
 * Regression suite for the payment races: the booking row is locked first, so
 * two concurrent confirmations can never both pass the hold check (that would
 * mean duplicate tickets and a negative reservedCount).
 */
describe('simulated payment concurrency', () => {
  beforeAll(cleanupIntegrationRows);
  afterAll(cleanupIntegrationRows);

  async function newCheckout(quantity = 2) {
    const user = await makeUser('CUSTOMER');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await createBooking({
      eventSlug: event.slug,
      selections: [{ ticketTypeId: ticketType.id, quantity }],
      customerName: 'Integration Tester',
      customerEmail: `it-pay-${Math.random().toString(36).slice(2, 8)}@integration.test`,
      user: { id: user.id, role: 'CUSTOMER' },
      idempotencyKey: uniqueKey('pay'),
    });
    return { booking, ticketType };
  }

  it('exactly one of two concurrent confirmations wins; no double tickets', async () => {
    const { booking, ticketType } = await newCheckout(2);

    const results = await Promise.allSettled([
      confirmSimulatedPayment({
        bookingId: booking.bookingId,
        outcome: 'SUCCESS',
        idempotencyKey: uniqueKey('concurrent-a'),
      }),
      confirmSimulatedPayment({
        bookingId: booking.bookingId,
        outcome: 'SUCCESS',
        idempotencyKey: uniqueKey('concurrent-b'),
      }),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

    const final = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.bookingId },
      select: { status: true },
    });
    const tickets = await prisma.ticket.count({
      where: { bookingItem: { bookingId: booking.bookingId } },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    const payments = await prisma.payment.count({ where: { bookingId: booking.bookingId } });

    expect(final.status).toBe('CONFIRMED');
    expect(tickets).toBe(2);
    expect(stock.soldCount).toBe(2);
    expect(stock.reservedCount).toBe(0);
    expect(payments).toBe(1);
  });

  it('replays the same idempotency key to the same outcome without new tickets', async () => {
    const { booking, ticketType } = await newCheckout(2);
    const idempotencyKey = uniqueKey('replay');

    const first = await confirmSimulatedPayment({
      bookingId: booking.bookingId,
      outcome: 'SUCCESS',
      idempotencyKey,
    });
    const replay = await confirmSimulatedPayment({
      bookingId: booking.bookingId,
      outcome: 'SUCCESS',
      idempotencyKey,
    });

    expect(replay.status).toBe('CONFIRMED');
    expect(replay.bookingReference).toBe(first.bookingReference);
    expect([...replay.ticketCodes].sort()).toEqual([...first.ticketCodes].sort());

    const tickets = await prisma.ticket.count({
      where: { bookingItem: { bookingId: booking.bookingId } },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(tickets).toBe(2);
    expect(stock.soldCount).toBe(2);
    expect(stock.reservedCount).toBe(0);
  });

  it('refuses a key that already belongs to a different booking', async () => {
    const first = await newCheckout(1);
    const second = await newCheckout(1);
    const idempotencyKey = uniqueKey('cross-booking');

    await confirmSimulatedPayment({
      bookingId: first.booking.bookingId,
      outcome: 'SUCCESS',
      idempotencyKey,
    });

    await expect(
      confirmSimulatedPayment({
        bookingId: second.booking.bookingId,
        outcome: 'SUCCESS',
        idempotencyKey,
      }),
    ).rejects.toThrow(/different booking/i);

    const untouched = await prisma.booking.findUniqueOrThrow({
      where: { id: second.booking.bookingId },
      select: { status: true },
    });
    const payments = await prisma.payment.count({ where: { bookingId: second.booking.bookingId } });
    expect(untouched.status).toBe('PENDING');
    expect(payments).toBe(0);
  });

  it('refuses a SUCCESS payment when the event has been cancelled', async () => {
    const user = await makeUser('CUSTOMER');
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const booking = await createBooking({
      eventSlug: event.slug,
      selections: [{ ticketTypeId: ticketType.id, quantity: 1 }],
      customerName: 'Integration Tester',
      customerEmail: `it-pay-blocked-${Math.random().toString(36).slice(2, 8)}@integration.test`,
      user: { id: user.id, role: 'CUSTOMER' },
      idempotencyKey: uniqueKey('pay-blocked'),
    });

    await prisma.event.update({ where: { id: event.id }, data: { status: 'CANCELLED' } });

    await expect(
      confirmSimulatedPayment({
        bookingId: booking.bookingId,
        outcome: 'SUCCESS',
        idempotencyKey: uniqueKey('blocked-sale'),
      }),
    ).rejects.toThrow(/no longer open for bookings/i);

    // The refused sale must not consume the hold.
    const final = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.bookingId },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(final.status).toBe('PENDING');
    expect(stock.reservedCount).toBe(1);
  });

  it('lets a customer back out of a hold on a cancelled event via CANCELLATION', async () => {
    const event = await makeEvent();
    const ticketType = await makeTicketType(event.id, { totalInventory: 10 });
    const buyer = await makeUser('CUSTOMER');
    const booking = await makeHeldBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 2,
      userId: buyer.id,
    });
    await prisma.event.update({ where: { id: event.id }, data: { status: 'CANCELLED' } });

    const result = await confirmSimulatedPayment({
      bookingId: booking.id,
      outcome: 'CANCELLATION',
      idempotencyKey: uniqueKey('backout'),
    });

    expect(result.status).toBe('CANCELLED');
    const final = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      select: { status: true },
    });
    const stock = await prisma.ticketType.findUniqueOrThrow({ where: { id: ticketType.id } });
    expect(final.status).toBe('CANCELLED');
    expect(stock.reservedCount).toBe(0);
  });
});
