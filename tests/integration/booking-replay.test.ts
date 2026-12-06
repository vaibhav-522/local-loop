import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { prisma } from '@/lib/prisma';
import { BookingError, createBooking } from '@/modules/bookings/reservation';
import type { SessionUser } from '@/lib/permissions';
import {
  cleanupIntegrationRows,
  makeCategory,
  makeEvent,
  makeTicketType,
  makeUser,
  uniqueKey,
} from './helpers';

/**
 * Idempotent replay + currency rules for createBooking():
 *  - a key replays only the SAME order (event, selections, owner),
 *  - only while the hold is still live (never a dead booking),
 *  - stored totals are replayed as-is (no re-pricing from current settings),
 *  - carts mixing ticket currencies are rejected instead of mis-priced.
 */
describe('booking replay and currency', () => {
  beforeAll(cleanupIntegrationRows);
  afterAll(cleanupIntegrationRows);

  function session(u: { id: string; name?: string | null }): SessionUser {
    return { id: u.id, role: 'CUSTOMER', name: u.name ?? null };
  }

  async function freshEvent() {
    const organizer = await makeUser('ORGANIZER');
    const category = await makeCategory();
    const event = await makeEvent({
      organizerId: organizer.id,
      categoryId: category.id,
      status: 'PUBLISHED',
    });
    const ticket = await makeTicketType(event.id, { priceMinor: 50_000 });
    return { event, ticket };
  }

  it('rejects an order that mixes ticket currencies', async () => {
    const { event } = await freshEvent();
    const inr = await makeTicketType(event.id, { priceMinor: 50_000, currency: 'INR' });
    const usd = await makeTicketType(event.id, { priceMinor: 5_000, currency: 'USD' });
    const key = uniqueKey('mixed');

    const err = await createBooking({
      eventSlug: event.slug,
      selections: [
        { ticketTypeId: inr.id, quantity: 1 },
        { ticketTypeId: usd.id, quantity: 1 },
      ],
      customerName: 'Mixed Currency',
      customerEmail: 'mixed@it.test',
      user: null,
      idempotencyKey: key,
    }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(BookingError);
    expect((err as BookingError).code).toBe('MIXED_CURRENCY');

    // Nothing may be held or persisted for a rejected cart.
    expect(
      await prisma.booking.findUnique({ where: { idempotencyKey: key } }),
    ).toBeNull();
  });

  it('replays the same key to the same live hold, with stored totals', async () => {
    const { event, ticket } = await freshEvent();
    const user = await makeUser('CUSTOMER');
    const key = uniqueKey('replay');
    const selections = [{ ticketTypeId: ticket.id, quantity: 2 }];

    const first = await createBooking({
      eventSlug: event.slug,
      selections,
      customerName: 'Replay Tester',
      customerEmail: 'replay@it.test',
      user: session(user),
      idempotencyKey: key,
    });

    // Mutate the stored total — a replay must serve the STORED amount, not
    // re-price from current platform settings.
    await prisma.booking.update({
      where: { id: first.bookingId },
      data: { totalMinor: 123_456 },
    });

    const replay = await createBooking({
      eventSlug: event.slug,
      selections,
      customerName: 'Replay Tester',
      customerEmail: 'replay@it.test',
      user: session(user),
      idempotencyKey: key,
    });

    expect(replay.bookingId).toBe(first.bookingId);
    expect(replay.pricing.totalMinor).toBe(123_456);
    // Exactly one hold exists for the key — no duplicate inventory hold.
    const count = await prisma.booking.count({ where: { idempotencyKey: key } });
    expect(count).toBe(1);
  });

  it('rejects the key when the selections differ', async () => {
    const { event, ticket } = await freshEvent();
    const key = uniqueKey('swap');
    const base = { customerName: 'Swap', customerEmail: 'swap@it.test', user: null };

    await createBooking({
      eventSlug: event.slug,
      selections: [{ ticketTypeId: ticket.id, quantity: 1 }],
      ...base,
      idempotencyKey: key,
    });

    const err = await createBooking({
      eventSlug: event.slug,
      selections: [{ ticketTypeId: ticket.id, quantity: 5 }],
      ...base,
      idempotencyKey: key,
    }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(BookingError);
    expect((err as BookingError).code).toBe('IDEMPOTENCY_KEY_REUSE');
  });

  it('rejects the key when a different customer replays it', async () => {
    const { event, ticket } = await freshEvent();
    const owner = await makeUser('CUSTOMER');
    const stranger = await makeUser('CUSTOMER');
    const key = uniqueKey('owner');
    const selections = [{ ticketTypeId: ticket.id, quantity: 1 }];

    await createBooking({
      eventSlug: event.slug,
      selections,
      customerName: 'Owner',
      customerEmail: 'owner@it.test',
      user: session(owner),
      idempotencyKey: key,
    });

    const err = await createBooking({
      eventSlug: event.slug,
      selections,
      customerName: 'Stranger',
      customerEmail: 'stranger@it.test',
      user: session(stranger),
      idempotencyKey: key,
    }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(BookingError);
    expect((err as BookingError).code).toBe('IDEMPOTENCY_KEY_REUSE');
  });

  it('never replays a dead booking as a live hold', async () => {
    const { event, ticket } = await freshEvent();
    const key = uniqueKey('dead');
    const selections = [{ ticketTypeId: ticket.id, quantity: 1 }];
    const base = { eventSlug: event.slug, selections, customerName: 'Dead', customerEmail: 'dead@it.test', user: null };

    const hold = await createBooking({ ...base, idempotencyKey: key });

    // EXPIRED (a dead hold): replay must be a clean 410, not a walk to payment.
    await prisma.booking.update({ where: { id: hold.bookingId }, data: { status: 'EXPIRED' } });
    const expired = await createBooking({ ...base, idempotencyKey: key }).catch((e: unknown) => e);
    expect(expired).toBeInstanceOf(BookingError);
    expect((expired as BookingError).code).toBe('HOLD_EXPIRED');
    expect((expired as BookingError).status).toBe(410);

    // CONFIRMED: a distinct, explicit error pointing at My bookings.
    await prisma.booking.update({
      where: { id: hold.bookingId },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    });
    const confirmed = await createBooking({ ...base, idempotencyKey: key }).catch((e: unknown) => e);
    expect(confirmed).toBeInstanceOf(BookingError);
    expect((confirmed as BookingError).code).toBe('ALREADY_CONFIRMED');
  });
});
