import { prisma } from '@/lib/prisma';

/**
 * Recompute and persist Event.minPriceMinor (cheapest ACTIVE ticket, paise).
 * Call after any ticket type create/update/delete and during seed.
 */
export async function recomputeEventMinPrice(eventId: string): Promise<void> {
  const cheapest = await prisma.ticketType.aggregate({
    where: { eventId, isActive: true },
    _min: { priceMinor: true },
  });
  const minPriceMinor = cheapest._min.priceMinor ?? 0;
  await prisma.event.update({
    where: { id: eventId },
    data: { minPriceMinor },
  });
}
