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
 * - Idempotent on `idempotencyKey` (stored as Payment.transactionReference):
 *   replaying the same key returns the original outcome, never double-issues.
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
    // Idempotent replay.
    const prior = await tx.payment.findUnique({
      where: { transactionReference: input.idempotencyKey },
      include: { booking: { select: { bookingReference: true } } },
    });
    if (prior) {
      const codes = await tx.ticket.findMany({
        where: { bookingItem: { bookingId: input.bookingId } },
        select: { ticketCode: true },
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
      include: { items: true },
    });
    if (!booking) throw new Error('Booking not found.');

    // Expired holds can never be paid.
    if (!isHoldActive(booking.status as BookingStatus, booking.expiresAt)) {
      throw new Error('This booking hold has expired. Please start a new booking.');
    }

    const ok = input.outcome === 'SUCCESS';
    const nextStatus: BookingStatus = ok
      ? 'CONFIRMED'
      : input.outcome === 'FAILURE'
        ? 'FAILED'
        : 'CANCELLED';

    // Validate both legs of the two-step transition.
    assertTransition(booking.status as BookingStatus, 'AWAITING_PAYMENT');
    assertTransition('AWAITING_PAYMENT', nextStatus);
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'AWAITING_PAYMENT' },
    });
    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        previousStatus: booking.status,
        newStatus: 'AWAITING_PAYMENT',
        reason: 'Payment submitted (simulated)',
      },
    });

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: nextStatus,
        ...(ok ? { confirmedAt: new Date() } : {}),
        ...(!ok ? { cancelReason: `Simulated payment ${input.outcome.toLowerCase()}` } : {}),
      },
    });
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
