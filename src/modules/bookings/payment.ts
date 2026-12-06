import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getBookingSettings } from '@/modules/bookings/settings';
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
 * - Lock ordering is uniform across the booking flows: TicketType rows (sorted)
 *   are locked BEFORE the Booking row, which is itself locked before the
 *   Event row — the same order createBooking() uses. No inverted lock
 *   acquisition sequence can therefore deadlock against a checkout hold.
 * - The booking row is locked with SELECT … FOR UPDATE, so two concurrent
 *   confirmations (even with DIFFERENT idempotency keys) are serialized: the
 *   loser sees a terminal hold status and aborts instead of double-issuing tickets.
 * - Idempotent on `idempotencyKey` (stored as Payment.transactionReference);
 *   replaying the same key returns the original outcome, never double-issues,
 *   and is rejected if that key belongs to a different booking.
 * - Status flips are conditional (WHERE status = <read status>) as a second
 *   line of defence before any inventory or ticket is moved.
 * - SUCCESS: booking → CONFIRMED, reserved → sold, per-attendee Ticket rows issued.
 *   Requires a live hold (PENDING/AWAITING_PAYMENT before expiresAt).
 * - FAILURE/CANCELLATION: booking → FAILED/CANCELLED, hold released, no tickets.
 *   Settleable from any live hold — including one that already passed its
 *   expiresAt but has not been swept yet — because no money moved in.
 * - A FAILED booking never held stock; an explicit retry re-arms a fresh hold
 *   (FAILED → AWAITING_PAYMENT) before the outcome is settled.
 * - ALL outcomes are recorded in BookingStatusHistory + a Payment row.
 * - The event must be PUBLISHED before a sale (SUCCESS) is accepted; a stopped
 *   event never takes new money. FAILED/CANCELLATION outcomes only settle the
 *   hold, so they remain available for back-outs/failures on stopped events.
 */
export async function confirmSimulatedPayment(input: {
  bookingId: string;
  outcome: PaymentOutcome;
  idempotencyKey: string;
}): Promise<ConfirmPaymentResult> {
  const settings = await getBookingSettings();

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { items: true, event: { select: { id: true, status: true } } },
    });
    if (!booking) throw new Error('Booking not found.');

    // Lock every affected ticket row in a deterministic (sorted) order BEFORE
    // touching the booking row — same ordering createBooking() uses.
    const ids = [...new Set(booking.items.map((i) => i.ticketTypeId))].sort();
    if (ids.length > 0) {
      await tx.$queryRawUnsafe(
        `SELECT id FROM "TicketType" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`,
        ids,
      );
    }

    // Serialize on the booking row before reading any payment state.
    const lock = await tx.$queryRawUnsafe<{ id: string }[]>(
      'SELECT id FROM "Booking" WHERE id = $1 FOR UPDATE',
      input.bookingId,
    );
    if (lock.length === 0) throw new Error('Booking not found.');

    // Re-read under the lock so decisions use committed, current state.
    const current = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { items: true, event: { select: { id: true, status: true } } },
    });
    if (!current) throw new Error('Booking not found.');

    const bookingNow = current;

    // Idempotent replay (visible now that any racing writer has committed).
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

    // Serialize against the admin decision: the event row is locked FOR SHARE,
    // so the status flip above (or below) cannot interleave between this lock
    // and the guard read. The status is read IN THE SAME locked statement — a
    // value read before the lock could be stale if the admin's flip commits
    // in between, letting a sale land on a cancelled event.
    const eventLock = await tx.$queryRawUnsafe<{ id: string; status: string }[]>(
      'SELECT id, status FROM "Event" WHERE id = $1 FOR SHARE',
      bookingNow.event.id,
    );
    const lockedEvent = eventLock[0];
    if (!lockedEvent) throw new Error('Event not found.');
    const eventStatus = lockedEvent.status;

    const status = bookingNow.status as BookingStatus;
    const ok = input.outcome === 'SUCCESS';

    // A cancelled or unpublished event must never accept new money: holds for
    // those events are released at cancellation/unpublish time, and this is the
    // final defence before any inventory or ticket is moved. Only a real sale
    // (SUCCESS) is refused — FAILED/CANCELLATION outcomes never move money in,
    // so customers must still be able to back out of or fail their own hold on
    // a stopped event.
    if (ok && eventStatus !== 'PUBLISHED') {
      throw new Error('This event is no longer open for bookings.');
    }

    // Terminal states accept nothing further.
    if (status === 'CONFIRMED' || status === 'CANCELLED' || status === 'EXPIRED') {
      throw new Error('This booking has already been processed.');
    }

    let fromStatus: BookingStatus = status;
    let expiresAt = bookingNow.expiresAt;

    // Retry leg: a FAILED booking never held (or has already released) stock —
    // an explicit retry re-arms a fresh hold before the outcome is settled.
    if (status === 'FAILED') {
      const nextStatus: BookingStatus = 'AWAITING_PAYMENT';
      assertTransition('FAILED', nextStatus);
      const expiresAtNew = new Date(Date.now() + settings.checkoutHoldMinutes * 60_000);
      const flipped = await tx.booking.updateMany({
        where: { id: bookingNow.id, status: 'FAILED' },
        data: {
          status: nextStatus,
          expiresAt: expiresAtNew,
          cancelReason: null,
          cancelledAt: null,
          confirmedAt: null,
        },
      });
      if (flipped.count === 0) throw new Error('This booking has already been processed.');
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: bookingNow.id,
          previousStatus: 'FAILED',
          newStatus: nextStatus,
          reason: 'Retry: payment hold re-armed',
        },
      });
      fromStatus = nextStatus;
      expiresAt = expiresAtNew;
    }

    if (fromStatus !== 'AWAITING_PAYMENT') {
      const step1 = await tx.booking.updateMany({
        where: { id: bookingNow.id, status: fromStatus },
        data: { status: 'AWAITING_PAYMENT' },
      });
      if (step1.count === 0) throw new Error('This booking has already been processed.');
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: bookingNow.id,
          previousStatus: fromStatus,
          newStatus: 'AWAITING_PAYMENT',
          reason: 'Payment submitted (simulated)',
        },
      });
    }

    if (ok) {
      // A sale requires a live hold. (A FAILED retry has just been re-armed, so
      // this is only reachable from PENDING/AWAITING_PAYMENT.)
      if (!isHoldActive(fromStatus, expiresAt, new Date())) {
        throw new Error('This booking hold has expired. Please start a new booking.');
      }
      // PENDING → AWAITING_PAYMENT → CONFIRMED (two legal steps; the step above
      // already moved PENDING → AWAITING_PAYMENT when needed).
      assertTransition(fromStatus, 'AWAITING_PAYMENT');
      assertTransition('AWAITING_PAYMENT', 'CONFIRMED');

      const step2 = await tx.booking.updateMany({
        where: { id: bookingNow.id, status: 'AWAITING_PAYMENT' },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });
      if (step2.count === 0) throw new Error('This booking has already been processed.');
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: bookingNow.id,
          previousStatus: 'AWAITING_PAYMENT',
          newStatus: 'CONFIRMED',
          reason: 'Simulated payment succeeded',
        },
      });
    } else {
      const nextStatus: BookingStatus = input.outcome === 'FAILURE' ? 'FAILED' : 'CANCELLED';
      // FAILURE/CANCELLATION only settle the hold — the hold may already be
      // past its expiry (not yet swept), which must not block a back-out/failed
      // payment from settling.
      assertTransition(fromStatus, nextStatus);
      const step2 = await tx.booking.updateMany({
        where: { id: bookingNow.id, status: 'AWAITING_PAYMENT' },
        data: {
          status: nextStatus,
          cancelReason: `Simulated payment ${input.outcome.toLowerCase()}`,
          ...(nextStatus === 'CANCELLED' ? { cancelledAt: new Date() } : {}),
        },
      });
      if (step2.count === 0) throw new Error('This booking has already been processed.');
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: bookingNow.id,
          previousStatus: 'AWAITING_PAYMENT',
          newStatus: nextStatus,
          reason: `Simulated payment ${input.outcome.toLowerCase()}`,
        },
      });
    }

    await tx.payment.create({
      data: {
        bookingId: bookingNow.id,
        provider: 'simulation',
        mode: 'SIMULATED',
        amountMinor: bookingNow.totalMinor,
        currency: bookingNow.currency,
        status: ok ? 'SUCCEEDED' : input.outcome === 'FAILURE' ? 'FAILED' : 'CANCELLED',
        transactionReference: input.idempotencyKey,
        failureReason: ok ? null : `Simulated ${input.outcome.toLowerCase()}`,
        simulatedResponse: { outcome: input.outcome, processedAt: new Date().toISOString() },
      },
    });

    const ticketCodes: string[] = [];
    if (ok) {
      for (const item of bookingNow.items) {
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
      for (const item of bookingNow.items) {
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: { reservedCount: { decrement: item.quantity } },
        });
      }
    }

    return {
      status: ok ? 'CONFIRMED' : (input.outcome === 'FAILURE' ? 'FAILED' : 'CANCELLED'),
      bookingReference: bookingNow.bookingReference,
      ticketCodes,
      transactionReference: input.idempotencyKey,
    };
  }, { timeout: 15_000 });
}
