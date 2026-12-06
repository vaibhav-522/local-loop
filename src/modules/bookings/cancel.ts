import { prisma } from '@/lib/prisma';
import { AuthorizationError, type Role } from '@/lib/permissions';
import { canCancelBooking } from '@/modules/bookings/inventory-rules';
import { getBookingSettings } from '@/modules/bookings/settings';
import { assertTransition, type BookingStatus } from '@/modules/bookings/state-machine';

export interface CancelResult {
  bookingReference: string;
  refundedMinor: number;
  ticketsCancelled: number;
}

export interface CancelBookingInput {
  bookingId: string;
  reason: string;
  /** Audit actor (recorded in BookingStatusHistory). */
  actorId?: string;
  /**
   * Authorization subject. When present the booking must belong to this user;
   * ADMIN passes for any booking. Omit only for internal/system callers.
   */
  actor?: { id: string; role: Role };
  /** Cross-check: the caller's reference must match the loaded booking. */
  expectedReference?: string;
  /**
   * Platform-initiated cancellation (event cancelled by an admin): skips the
   * customer-facing cutoff window. Status legality is still enforced by the
   * state machine, and inventory is returned according to the current status.
   */
  force?: boolean;
}

/**
 * Cancel a confirmed booking and refund the simulated payment.
 *
 * Concurrency: locks are always taken in a deterministic order — TicketType
 * rows (sorted) first, then the Booking row — mirroring createBooking(), so a
 * checkout hold and a cancellation can never deadlock against each other. The
 * status flip is a conditional updateMany on the status we read, so a second,
 * concurrent cancel finds 0 rows affected and aborts BEFORE any inventory is
 * decremented or a refund is written.
 */
export async function cancelBooking(input: CancelBookingInput): Promise<CancelResult> {
  const settings = await getBookingSettings();

  return prisma.$transaction(async (tx) => {
    // Read for the affected ticket ids (lock ordering happens below).
    const initial = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { event: true, items: true, payments: true },
    });
    if (!initial) throw new Error('Booking not found.');

    const ids = [...new Set(initial.items.map((i) => i.ticketTypeId))].sort();
    if (ids.length > 0) {
      await tx.$queryRawUnsafe(
        `SELECT id FROM "TicketType" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`,
        ids,
      );
    }

    const lock = await tx.$queryRawUnsafe<{ id: string }[]>(
      'SELECT id FROM "Booking" WHERE id = $1 FOR UPDATE',
      input.bookingId,
    );
    if (lock.length === 0) throw new Error('Booking not found.');

    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { event: true, items: true, payments: true },
    });
    if (!booking) throw new Error('Booking not found.');

    // --- Authorization (checked under the lock, so it can't be raced) ---
    if (input.actor && input.actor.role !== 'ADMIN') {
      if (!booking.userId || booking.userId !== input.actor.id) {
        throw new AuthorizationError('You can only cancel your own bookings.');
      }
    }
    if (input.expectedReference && input.expectedReference !== booking.bookingReference) {
      throw new Error('That booking reference does not match this booking.');
    }

    if (!input.force) {
      const eligibility = canCancelBooking({
        status: booking.status,
        eventStartAt: booking.event.startAt,
        cutoffHours: settings.cancellationCutoffHours,
      });
      if (!eligibility.eligible) {
        throw new Error(eligibility.reason ?? 'This booking cannot be cancelled.');
      }
    }

    assertTransition(booking.status as BookingStatus, 'CANCELLED');
    const flipped = await tx.booking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: {
        status: 'CANCELLED',
        cancelReason: input.reason,
        cancelledAt: new Date(),
      },
    });
    if (flipped.count === 0) {
      throw new Error('This booking has already been cancelled.');
    }

    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        previousStatus: booking.status,
        newStatus: 'CANCELLED',
        reason: input.reason,
        actorId: input.actorId ?? null,
      },
    });

    // Return inventory according to the status we just left:
    //  CONFIRMED   → soldCount (money already accounted as sold)
    //  PENDING/…   → reservedCount (an unfunded hold)
    if (booking.status === 'CONFIRMED') {
      for (const item of booking.items) {
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: { soldCount: { decrement: item.quantity } },
        });
      }
    } else {
      for (const item of booking.items) {
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: { reservedCount: { decrement: item.quantity } },
        });
      }
    }

    // Every ticket on a cancelled (and refunded) booking becomes invalid —
    // including one that was already CHECKED_IN, which would otherwise keep
    // presenting as a valid entry pass on the ticket page. `checkedInAt` /
    // `checkedInById` are preserved as the attendance audit trail.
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
            ...(typeof succeeded.simulatedResponse === 'object' && succeeded.simulatedResponse !== null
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
