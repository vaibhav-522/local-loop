import { prisma } from '@/lib/prisma';
import { requireOwner, type SessionUser } from '@/lib/permissions';

export interface CheckInResult {
  ticketCode: string;
  status: 'CHECKED_IN' | 'ALREADY_CHECKED_IN' | 'CANCELLED';
  checkedInAt: Date | null;
  attendeeName?: string;
}

/**
 * Exactly-once check-in.
 *
 * The conditional update (`where status = ISSUED`) is the concurrency gate:
 * only one caller can flip ISSUED → CHECKED_IN. Losers read the row back and
 * get ALREADY_CHECKED_IN rather than a false success or a duplicate record.
 */
export async function checkInTicket(input: {
  eventSlug: string;
  ticketCode: string;
  actor: SessionUser;
}): Promise<CheckInResult> {
  return prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { ticketCode: input.ticketCode },
      include: {
        bookingItem: {
          include: {
            booking: {
              include: {
                event: { select: { id: true, slug: true, organizerId: true } },
              },
            },
          },
        },
      },
    });

    if (!ticket || ticket.bookingItem.booking.event.slug !== input.eventSlug) {
      throw new Error('Ticket not found for this event.');
    }

    // Authorization: only the owning organizer (or admin) may check in.
    requireOwner(
      input.actor,
      ticket.bookingItem.booking.event.organizerId,
    );

    // A ticket under a non-confirmed booking is never valid for entry (a
    // cancelled/refunded booking must not scan in, even for legacy rows that
    // still carry an older ticket status).
    if (ticket.bookingItem.booking.status !== 'CONFIRMED') {
      return { ticketCode: input.ticketCode, status: 'CANCELLED', checkedInAt: null };
    }
    if (ticket.status === 'CANCELLED') {
      return { ticketCode: input.ticketCode, status: 'CANCELLED', checkedInAt: null };
    }
    if (ticket.status === 'CHECKED_IN') {
      return {
        ticketCode: input.ticketCode,
        status: 'ALREADY_CHECKED_IN',
        checkedInAt: ticket.checkedInAt,
        attendeeName: ticket.bookingItem.booking.customerName,
      };
    }

    const updated = await tx.ticket.updateMany({
      where: { id: ticket.id, status: 'ISSUED' },
      data: {
        status: 'CHECKED_IN',
        checkedInAt: new Date(),
        checkedInById: input.actor.id,
      },
    });

    if (updated.count === 0) {
      // Another request won the race — re-read and report truthfully.
      const fresh = await tx.ticket.findUniqueOrThrow({
        where: { id: ticket.id },
        select: { status: true, checkedInAt: true },
      });
      return {
        ticketCode: input.ticketCode,
        status: fresh.status === 'CHECKED_IN' ? 'ALREADY_CHECKED_IN' : 'CANCELLED',
        checkedInAt: fresh.checkedInAt,
      };
    }

    const final = await tx.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
      select: { checkedInAt: true },
    });
    return {
      ticketCode: input.ticketCode,
      status: 'CHECKED_IN',
      checkedInAt: final.checkedInAt,
      attendeeName: ticket.bookingItem.booking.customerName,
    };
  }, { timeout: 10_000 });
}
