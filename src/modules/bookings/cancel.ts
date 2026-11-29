import { prisma } from '@/lib/prisma';
import { canCancelBooking } from '@/modules/bookings/inventory-rules';
import { getBookingSettings } from '@/modules/bookings/settings';
import { assertTransition, type BookingStatus } from '@/modules/bookings/state-machine';

export interface CancelResult {
  bookingReference: string;
  refundedMinor: number;
  ticketsCancelled: number;
}

/** Cancel a confirmed booking and refund the simulated payment. */
export async function cancelBooking(input: {
  bookingId: string;
  reason: string;
  actorId?: string;
}): Promise<CancelResult> {
  const settings = await getBookingSettings();

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { event: true, items: true, payments: true },
    });
    if (!booking) throw new Error('Booking not found.');

    const eligibility = canCancelBooking({
      status: booking.status,
      eventStartAt: booking.event.startAt,
      cutoffHours: settings.cancellationCutoffHours,
    });
    if (!eligibility.eligible) {
      throw new Error(eligibility.reason ?? 'This booking cannot be cancelled.');
    }

    assertTransition(booking.status as BookingStatus, 'CANCELLED');
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CANCELLED',
        cancelReason: input.reason,
        cancelledAt: new Date(),
      },
    });
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        previousStatus: booking.status,
        newStatus: 'CANCELLED',
        reason: input.reason,
        actorId: input.actorId ?? null,
      },
    });

    // Return sold inventory (no holds exist on confirmed bookings).
    for (const item of booking.items) {
      await tx.ticketType.update({
        where: { id: item.ticketTypeId },
        data: { soldCount: { decrement: item.quantity } },
      });
    }

    const activeTickets = await tx.ticket.updateMany({
      where: {
        bookingItem: { bookingId: booking.id },
        status: { in: ['ISSUED', 'CHECKED_IN'] },
      },
      data: { status: 'CANCELLED' },
    });

    // Simulated refund: mark the successful payment REFUNDED.
    const succeeded = booking.payments.find((p) => p.status === 'SUCCEEDED');
    if (succeeded) {
      await tx.payment.update({
        where: { id: succeeded.id },
        data: {
          status: 'REFUNDED',
          simulatedResponse: {
            ...(typeof succeeded.simulatedResponse === 'object' &&
            succeeded.simulatedResponse !== null
              ? succeeded.simulatedResponse
              : {}),
            refundedAt: new Date().toISOString(),
          },
        },
      });
    }

    return {
      bookingReference: booking.bookingReference,
      refundedMinor: succeeded ? succeeded.amountMinor : 0,
      ticketsCancelled: activeTickets.count,
    };
  }, { timeout: 15_000 });
}
