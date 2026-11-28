import { prisma } from '@/lib/prisma';
import { isHoldActive } from '@/modules/bookings/state-machine';

/**
 * Release inventory holds whose booking expired (spec §10).
 * Safe to run repeatedly: only PENDING/AWAITING_PAYMENT holds past their
 * `expiresAt` are released (reservedCount decremented, booking → EXPIRED).
 * Run via `npm run release:holds`, or call releaseExpiredHolds() after booking
 * operations create new holds.
 */
export async function releaseExpiredHolds(now: Date = new Date()): Promise<{ released: number }> {
  const held = await prisma.booking.findMany({
    where: {
      status: { in: ['PENDING', 'AWAITING_PAYMENT'] },
      expiresAt: { not: null },
    },
    select: {
      id: true,
      expiresAt: true,
      status: true,
      items: { select: { ticketTypeId: true, quantity: true } },
    },
  });

  let released = 0;

  for (const booking of held) {
    if (!booking.expiresAt) continue;
    if (!isHoldActive(booking.status, booking.expiresAt, now)) {
      // Expired → release and mark EXPIRED.
      await prisma.$transaction(async (tx) => {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: 'EXPIRED' },
        });
        // Reserved quantities only — decrement per held line.
        for (const item of booking.items) {
          const tt = await tx.ticketType.findUnique({ where: { id: item.ticketTypeId } });
          if (tt) {
            await tx.ticketType.update({
              where: { id: item.ticketTypeId },
              data: { reservedCount: Math.max(0, tt.reservedCount - item.quantity) },
            });
          }
        }
        void tx;
      });
      released += 1;
    }
  }

  return { released };
}

/** Helper used by checkout flows to check/expire a hold right before payment. */
export async function expireHoldIfPast(bookingId: string, now: Date = new Date()): Promise<boolean> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { status: true, expiresAt: true },
  });
  if (!booking) return false;
  if (!booking.expiresAt) return false;
  if (isHoldActive(booking.status, booking.expiresAt, now)) return false;

  await prisma.booking.update({ where: { id: bookingId }, data: { status: 'EXPIRED' } });
  return true;
}
