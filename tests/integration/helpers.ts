import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';

/**
 * Shared fixtures for integration tests (tests/integration/**).
 *
 * Everything is created under unique identifiers so tests never collide with
 * seeded demo data, and `cleanup()` removes rows in FK-safe order.
 */

const RUN_SUFFIX = '@integration.test';

export function unique(prefix: string): string {
  return `${prefix}-${randomBytes(5).toString('hex')}`;
}

export function uniqueKey(prefix = 'idem'): string {
  return `${prefix}-${randomBytes(8).toString('hex')}`;
}

export async function makeUser(
  role: 'CUSTOMER' | 'ORGANIZER' | 'ADMIN' = 'CUSTOMER',
  name = 'Integration Tester',
) {
  return prisma.user.create({
    data: { name, email: `${unique('it')}${RUN_SUFFIX}`, role },
  });
}

export async function makeCategory() {
  return prisma.category.create({
    data: { name: unique('Category'), slug: `it-${unique('slug')}` },
  });
}

export async function makeEvent(
  options: {
    organizerId?: string;
    categoryId?: string;
    status?: 'DRAFT' | 'SUBMITTED' | 'PUBLISHED';
    startAt?: Date;
    city?: string;
  } = {},
) {
  const organizerId =
    options.organizerId ?? (await makeUser('ORGANIZER')).id;
  const categoryId = options.categoryId ?? (await makeCategory()).id;
  const slug = `it-${unique('event')}`;
  const startAt = options.startAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  return prisma.event.create({
    data: {
      organizerId,
      categoryId,
      title: `Integration Event ${slug}`,
      slug,
      summary: 'Integration test event summary.',
      description: 'Integration test event description long enough to satisfy validation.',
      posterUrl: '/images/placeholders/default.svg',
      venueName: 'Test Venue',
      address: '1 Test Street',
      city: options.city ?? 'Pune',
      startAt,
      endAt: new Date(startAt.getTime() + 3 * 60 * 60 * 1000),
      cancellationPolicy: 'Standard test cancellation policy applies here.',
      status: options.status ?? 'PUBLISHED',
      publishedAt: options.status === 'DRAFT' || options.status === 'SUBMITTED' ? null : new Date(),
    },
  });
}

export async function makeTicketType(
  eventId: string,
  options: Partial<{
    totalInventory: number;
    priceMinor: number;
    maxPerOrder: number;
    salesStartAt: Date;
    salesEndAt: Date;
    isActive: boolean;
    currency: string;
  }> = {},
) {
  return prisma.ticketType.create({
    data: {
      eventId,
      name: unique('General Admission'),
      priceMinor: options.priceMinor ?? 50_000,
      currency: options.currency ?? 'INR',
      totalInventory: options.totalInventory ?? 10,
      minPerOrder: 1,
      maxPerOrder: options.maxPerOrder ?? 10,
      salesStartAt: options.salesStartAt ?? new Date(Date.now() - 60 * 60 * 1000),
      salesEndAt: options.salesEndAt ?? new Date(Date.now() + 6 * 60 * 60 * 1000),
      isActive: options.isActive ?? true,
    },
  });
}

/** A booking in CONFIRMED state with issued tickets and a SUCCEEDED payment. */
export async function makeConfirmedBooking(input: {
  eventId: string;
  ticketTypeId: string;
  quantity: number;
  userId?: string | null;
}) {
  const ticketType = await prisma.ticketType.findUniqueOrThrow({
    where: { id: input.ticketTypeId },
  });
  const lineTotal = ticketType.priceMinor * input.quantity;

  const booking = await prisma.booking.create({
    data: {
      bookingReference: `LL-${randomBytes(5).toString('hex').toUpperCase()}`,
      idempotencyKey: uniqueKey('booking'),
      userId: input.userId ?? null,
      customerName: 'Integration Tester',
      customerEmail: `${unique('buyer')}${RUN_SUFFIX}`,
      eventId: input.eventId,
      status: 'CONFIRMED',
      currency: 'INR',
      subtotalMinor: lineTotal,
      totalMinor: lineTotal,
      confirmedAt: new Date(),
      items: {
        create: [
          {
            ticketTypeId: input.ticketTypeId,
            ticketNameSnapshot: ticketType.name,
            unitPriceMinor: ticketType.priceMinor,
            quantity: input.quantity,
            lineTotalMinor: lineTotal,
          },
        ],
      },
      history: {
        create: { previousStatus: null, newStatus: 'CONFIRMED', reason: 'Fixture' },
      },
    },
    include: { items: true },
  });

  await prisma.ticketType.update({
    where: { id: input.ticketTypeId },
    data: { soldCount: { increment: input.quantity } },
  });

  const items = booking.items;
  for (const item of items) {
    for (let i = 0; i < item.quantity; i++) {
      await prisma.ticket.create({
        data: {
          bookingItemId: item.id,
          ticketCode: `LL-${randomBytes(9).toString('hex').toUpperCase()}`,
          status: 'ISSUED',
        },
      });
    }
  }

  await prisma.payment.create({
    data: {
      bookingId: booking.id,
      provider: 'simulation',
      mode: 'SIMULATED',
      amountMinor: lineTotal,
      currency: 'INR',
      status: 'SUCCEEDED',
      transactionReference: uniqueKey('pay'),
    },
  });

  return booking;
}

/** A PENDING booking holding inventory, optionally already expired. */
export async function makeHeldBooking(input: {
  eventId: string;
  ticketTypeId: string;
  quantity: number;
  userId?: string | null;
  expiresAt?: Date;
}) {
  const ticketType = await prisma.ticketType.findUniqueOrThrow({
    where: { id: input.ticketTypeId },
  });
  const lineTotal = ticketType.priceMinor * input.quantity;

  const booking = await prisma.booking.create({
    data: {
      bookingReference: `LL-${randomBytes(5).toString('hex').toUpperCase()}`,
      idempotencyKey: uniqueKey('booking'),
      userId: input.userId ?? null,
      customerName: 'Integration Tester',
      customerEmail: `${unique('buyer')}${RUN_SUFFIX}`,
      eventId: input.eventId,
      status: 'PENDING',
      currency: 'INR',
      subtotalMinor: lineTotal,
      totalMinor: lineTotal,
      expiresAt: input.expiresAt ?? new Date(Date.now() + 10 * 60 * 1000),
      items: {
        create: [
          {
            ticketTypeId: input.ticketTypeId,
            ticketNameSnapshot: ticketType.name,
            unitPriceMinor: ticketType.priceMinor,
            quantity: input.quantity,
            lineTotalMinor: lineTotal,
          },
        ],
      },
      history: {
        create: { previousStatus: null, newStatus: 'PENDING', reason: 'Fixture' },
      },
    },
  });

  await prisma.ticketType.update({
    where: { id: input.ticketTypeId },
    data: { reservedCount: { increment: input.quantity } },
  });

  return booking;
}

/** Remove every row these tests created, in FK-safe order. Idempotent. */
export async function cleanupIntegrationRows(): Promise<void> {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: RUN_SUFFIX } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);

  const events = await prisma.event.findMany({
    where: { organizerId: { in: userIds } },
    select: { id: true },
  });
  const eventIds = events.map((e) => e.id);

  const bookings = await prisma.booking.findMany({
    where: { OR: [{ eventId: { in: eventIds } }, { userId: { in: userIds } }] },
    select: { id: true },
  });
  const bookingIds = bookings.map((b) => b.id);

  const categories = await prisma.category.findMany({
    where: { slug: { startsWith: 'it-' } },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.payment.deleteMany({ where: { bookingId: { in: bookingIds } } }),
    prisma.booking.deleteMany({ where: { id: { in: bookingIds } } }),
    prisma.event.deleteMany({ where: { id: { in: eventIds } } }),
    prisma.category.deleteMany({ where: { id: { in: categories.map((c) => c.id) } } }),
    prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } }),
    prisma.user.deleteMany({ where: { id: { in: userIds } } }),
  ]);
}
