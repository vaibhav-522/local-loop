import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { assertTransition, isHoldActive, type BookingStatus } from '@/modules/bookings/state-machine';
import type { PaymentOutcome } from '@/schemas/booking';

export interface ConfirmPaymentResult {
  status: 'CONFIRMED' | 'FAILED' | 'CANCELLED' | 'ALREADY_PROCESSED';
  bookingReference: string;
  ticketCodes: string[];
  transactionReference: string | null;
}

function makeTicketCode(): string {
  // Opaque, unguessable code — the QR encodes this, not any PII.
  return `LL-${randomBytes(9).toString('hex').toUpperCase()}`;
}

/**
 * Confirm a simulated payment for a PENDING/AWAITING_PAYMENT booking.
 *
 * - The booking row is locked with SELECT … FOR UPDATE first, so two concurrent
 *   confirmations (even with DIFFERENT idempotency keys) are serialized: the
 *   loser sees a non-hold status and aborts instead of double-issuing tickets.
 * - Idempotent on `idempotencyKey` (stored as Payment.transactionReference);
 *   replaying the same key returns the original outcome, never double-issues,
 *   and is rejected if that key belongs to a different booking.
 * - Status flips are conditional (WHERE status = <read status>) as a second
 *   line of defence before any inventory accounting happens.
 * - SUCCESS: booking → CONFIRMED, reserved → sold, per-attendee Ticket rows issued.
 * - FAILURE/CANCELLATION: booking → FAILED/CANCELLED, hold released, no tickets.
 * - ALL outcomes are recorded in BookingStatusHistory + a Payment row.
 */
export async function confirmSimulatedPayment(input: {
  bookingId: string;
  outcome: PaymentOutcome;
  idempotencyKey: string;
}): Promise<ConfirmPaymentResult> {
  return prisma.$transaction(async (tx) => {
    // 1. Serialize on the booking row before reading any payment state.
    const lock = await tx.$queryRawUnsafe<{ id: string }[]>(
      'SELECT id FROM "Booking" WHERE id = $1 FOR UPDATE',
      input.bookingId,
    );
    if (lock.length === 0) throw new Error('Booking not found.');

    // 2. Idempotent replay (visible now that any racing writer has committed).
    const prior = await tx.payment.findUnique({
      where: { transactionReference: input.idempotencyKey },
      include: { booking: { select: { bookingReference: true } } },
    });
    if (prior) {
      // A key identifies one (booking, outcome) pair — never serve another
      // booking's outcome or ticket list for a replayed key.
      if (prior.bookingId !== input.bookingId) {
        throw new Error('That idempotency key was already used for a different booking.');
      }
      const codes = await tx.ticket.findMany({
        where: { bookingItem: { bookingId: prior.bookingId } },
        select: { ticketCode: true },
        orderBy: { ticketCode: 'asc' },
      });
      return {
        status:
          prior.status === 'SUCCEEDED'
            ? 'CONFIRMED'
            : prior.status === 'FAILED'
              ? 'FAILED'
              : 'CANCELLED',
        bookingReference: prior.booking.bookingReference,
        ticketCodes: codes.map((c) => c.ticketCode),
        transactionReference: prior.transactionReference,
      };
    }

    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { items: true, event: { select: { status: true } } },
    });
    if (!booking) throw new Error('Booking not found.');

    // A cancelled or unpublished event must never accept new money: holds for
    // those events are released at cancellation/unpublish time, and this
    // guard is the final defence before any inventory or ticket is moved.
    if (booking.event.status !== 'PUBLISHED') {
      throw new Error('This event is no longer open for bookings.');
    }

    const status = booking.status as BookingStatus;

    // Already-processed (a concurrent confirmation won the race) vs expired hold.
    if (!isHoldActive(status, booking.expiresAt)) {
      if (status === 'CONFIRMED' || status === 'CANCELLED' || status === 'EXPIRED') {
        throw new Error('This booking has already been processed.');
      }
      throw new Error('This booking hold has expired. Please start a new booking.');
    }

    const ok = input.outcome === 'SUCCESS';
    const nextStatus: BookingStatus = ok
      ? 'CONFIRMED'
      : input.outcome === 'FAILURE'
        ? 'FAILED'
        : 'CANCELLED';

    // Validate both legs of the two-step transition.
    assertTransition(status, 'AWAITING_PAYMENT');
    assertTransition('AWAITING_PAYMENT', nextStatus);

    // Conditional flips — count === 0 means someone else changed the row.
    const step1 = await tx.booking.updateMany({
      where: { id: booking.id, status },
      data: { status: 'AWAITING_PAYMENT' },
    });
    if (step1.count === 0) throw new Error('This booking has already been processed.');
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        previousStatus: status,
        newStatus: 'AWAITING_PAYMENT',
        reason: 'Payment submitted (simulated)',
      },
    });

    const step2 = await tx.booking.updateMany({
      where: { id: booking.id, status: 'AWAITING_PAYMENT' },
      data: {
        status: nextStatus,
        ...(ok ? { confirmedAt: new Date() } : {}),
        ...(!ok ? { cancelReason: `Simulated payment ${input.outcome.toLowerCase()}` } : {}),
      },
    });
    if (step2.count === 0) throw new Error('This booking has already been processed.');
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        previousStatus: 'AWAITING_PAYMENT',
        newStatus: nextStatus,
        reason: `Simulated payment ${input.outcome.toLowerCase()}`,
      },
    });

    await tx.payment.create({
      data: {
        bookingId: booking.id,
        provider: 'simulation',
        mode: 'SIMULATED',
        amountMinor: booking.totalMinor,
        currency: booking.currency,
        status: ok ? 'SUCCEEDED' : input.outcome === 'FAILURE' ? 'FAILED' : 'CANCELLED',
        transactionReference: input.idempotencyKey,
        failureReason: ok ? null : `Simulated ${input.outcome.toLowerCase()}`,
        simulatedResponse: { outcome: input.outcome, processedAt: new Date().toISOString() },
      },
    });

    const ticketCodes: string[] = [];
    if (ok) {
      for (const item of booking.items) {
        // Reserved → sold; inventory accounting moves to the sold counter.
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: {
            reservedCount: { decrement: item.quantity },
            soldCount: { increment: item.quantity },
          },
        });
        for (let i = 0; i < item.quantity; i++) {
          const ticket = await tx.ticket.create({
            data: { bookingItemId: item.id, ticketCode: makeTicketCode(), status: 'ISSUED' },
          });
          ticketCodes.push(ticket.ticketCode);
        }
      }
    } else {
      // Release the hold.
      for (const item of booking.items) {
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: { reservedCount: { decrement: item.quantity } },
        });
      }
    }

    return {
      status: ok ? 'CONFIRMED' : nextStatus,
      bookingReference: booking.bookingReference,
      ticketCodes,
      transactionReference: input.idempotencyKey,
    };
  }, { timeout: 15_000 });
}
