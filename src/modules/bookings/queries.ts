import { prisma } from '@/lib/prisma';

/** Bookings belonging to the signed-in user, newest first. */
export async function listMyBookings(userId: string) {
  return prisma.booking.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      event: {
        select: { title: true, slug: true, startAt: true, venueName: true, city: true, posterUrl: true, timezone: true },
      },
      items: { select: { ticketNameSnapshot: true, quantity: true } },
      _count: { select: { items: true } },
    },
  });
}

/** A single booking with full detail, owned by the user. */
export async function getMyBooking(userId: string, bookingReference: string) {
  return prisma.booking.findFirst({
    where: { userId, bookingReference },
    include: {
      event: { select: { title: true, slug: true, startAt: true, venueName: true, city: true, timezone: true } },
      items: { include: { ticketType: { select: { name: true } } } },
      payments: { orderBy: { createdAt: 'desc' } },
      history: { orderBy: { createdAt: 'asc' } },
    },
  });
}

/** A ticket the user owns, by its opaque code. */
export async function getMyTicket(userId: string, ticketCode: string) {
  return prisma.ticket.findFirst({
    where: {
      ticketCode,
      bookingItem: { booking: { userId } },
    },
    include: {
      bookingItem: {
        include: {
          ticketType: { select: { name: true } },
          booking: {
            include: {
              event: {
                select: {
                  title: true,
                  slug: true,
                  startAt: true,
                  endAt: true,
                  venueName: true,
                  address: true,
                  city: true,
                  timezone: true,
                  posterUrl: true,
                },
              },
            },
          },
        },
      },
    },
  });
}
