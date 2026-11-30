import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { calculateOrderPrice, type PricingResult } from '@/modules/bookings/pricing';
import { checkTicketQuantity, isEventBookable, type TicketTypeRules } from '@/modules/bookings/inventory-rules';
import { getBookingSettings } from '@/modules/bookings/settings';
import { releaseExpiredHoldsTx } from '@/modules/bookings/release-expired-holds';
import type { SessionUser } from '@/lib/permissions';

/** Public result of creating a booking hold. */
export interface CreateBookingResult {
  bookingId: string;
  reference: string;
  expiresAt: Date;
  pricing: PricingResult;
}

/** Reasons a booking cannot be created — safe to surface to the client. */
export class BookingError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = 'BookingError';
  }
}

function makeReference(): string {
  return `LL-${randomBytes(5).toString('hex').toUpperCase()}`;
}

function toRules(t: {
  id: string;
  name: string;
  priceMinor: number;
  isActive: boolean;
  totalInventory: number;
  soldCount: number;
  reservedCount: number;
  minPerOrder: number;
  maxPerOrder: number;
  salesStartAt: Date;
  salesEndAt: Date;
}): TicketTypeRules {
  return t;
}

/**
 * Atomically create a PENDING booking with an inventory hold.
 *
 * - Validates event sales window + every requested ticket line.
 * - Recomputes ALL prices server-side (never trusts browser amounts).
 * - Uses a Prisma interactive transaction; row-level locks on TicketType via
 *   SELECT … FOR UPDATE ensure concurrent holds cannot oversell.
 * - Idempotency key makes retries safe: an existing booking is returned as-is.
 */
export async function createBooking(input: {
  eventSlug: string;
  selections: { ticketTypeId: string; quantity: number }[];
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  user: SessionUser | null;
  idempotencyKey: string;
}): Promise<CreateBookingResult> {
  const settings = await getBookingSettings();

  return prisma.$transaction(async (tx) => {
    // Idempotent replay: return the already-created booking.
    const existing = await tx.booking.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true, bookingReference: true, expiresAt: true },
    });
    if (existing) {
      const found = await tx.booking.findUniqueOrThrow({
        where: { id: existing.id },
        include: { items: true },
      });
      const pricing = calculateOrderPrice(
        found.items.map((i) => ({
          ticketName: i.ticketNameSnapshot,
          unitPriceMinor: i.unitPriceMinor,
          quantity: i.quantity,
          lineTotalMinor: i.lineTotalMinor,
        })),
        found.currency,
        settings,
        found.discountMinor,
      );
      return {
        bookingId: found.id,
        reference: found.bookingReference,
        expiresAt: found.expiresAt ?? new Date(Date.now() + settings.checkoutHoldMinutes * 60_000),
        pricing,
      };
    }

    const event = await tx.event.findUnique({
      where: { slug: input.eventSlug },
      include: { ticketTypes: true },
    });
    if (!event || !isEventBookable({
      isPublished: event.status === 'PUBLISHED',
      startAt: event.startAt,
      salesCutoffAt: event.startAt,
    })) {
      throw new BookingError('This event is not open for bookings.', 'EVENT_NOT_BOOKABLE', 409);
    }

    // Lock all affected ticket rows in a deterministic order to avoid deadlocks.
    const ids = [...new Set(input.selections.map((s) => s.ticketTypeId))].sort();
    await tx.$queryRawUnsafe(
      `SELECT id FROM "TicketType" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`,
      ids,
    );

    // Expired checkouts still hold stock — release them now, while we hold the
    // locks on these ticket rows, so stale holds can never block a fresh order.
    const released = await releaseExpiredHoldsTx(tx, { ticketTypeIds: ids });
    if (released > 0) {
      console.info(`[reservations] released ${released} expired hold(s) during checkout`);
    }

    const ticketRows = await tx.ticketType.findMany({
      where: { id: { in: ids } },
    });
    const byId = new Map(ticketRows.map((t) => [t.id, t]));

    if (ticketRows.some((t) => t.eventId !== event.id)) {
      throw new BookingError('A selected ticket does not belong to this event.', 'TICKET_EVENT_MISMATCH');
    }

    // Merge duplicate selections and validate each line.
    const merged = new Map<string, number>();
    for (const s of input.selections) {
      merged.set(s.ticketTypeId, (merged.get(s.ticketTypeId) ?? 0) + s.quantity);
    }

    const pricingLines: {
      ticketTypeId: string;
      ticketName: string;
      unitPriceMinor: number;
      quantity: number;
      lineTotalMinor: number;
    }[] = [];
    for (const [ticketTypeId, quantity] of merged) {
      const t = byId.get(ticketTypeId);
      if (!t) throw new BookingError('A selected ticket no longer exists.', 'TICKET_NOT_FOUND');
      const check = checkTicketQuantity(toRules(t), quantity);
      if (!check.ok) throw new BookingError(check.message, check.reason);
      pricingLines.push({
        ticketTypeId,
        ticketName: t.name,
        unitPriceMinor: t.priceMinor,
        quantity,
        lineTotalMinor: t.priceMinor * quantity,
      });
    }

    const pricing = calculateOrderPrice(
      pricingLines.map(({ ticketName, unitPriceMinor, quantity, lineTotalMinor }) => ({
        ticketName,
        unitPriceMinor,
        quantity,
        lineTotalMinor,
      })),
      settings.defaultCurrency,
      settings,
      0,
    );
    if (pricing.totalQuantity < 1) {
      throw new BookingError('Select at least one ticket.', 'EMPTY_CART');
    }

    const expiresAt = new Date(Date.now() + settings.checkoutHoldMinutes * 60_000);
    const booking = await tx.booking.create({
      data: {
        bookingReference: makeReference(),
        idempotencyKey: input.idempotencyKey,
        userId: input.user?.id ?? null,
        customerName: input.customerName,
        customerEmail: input.customerEmail.toLowerCase(),
        customerPhone: input.customerPhone || null,
        eventId: event.id,
        status: 'PENDING',
        currency: pricing.currency,
        subtotalMinor: pricing.subtotalMinor,
        feeMinor: pricing.feeMinor,
        taxMinor: pricing.taxMinor,
        discountMinor: pricing.discountMinor,
        totalMinor: pricing.totalMinor,
        expiresAt,
        items: {
          create: pricingLines.map((line) => ({
            ticketTypeId: line.ticketTypeId,
            ticketNameSnapshot: line.ticketName,
            unitPriceMinor: line.unitPriceMinor,
            quantity: line.quantity,
            lineTotalMinor: line.lineTotalMinor,
          })),
        },
        history: {
          create: { previousStatus: null, newStatus: 'PENDING', reason: 'Inventory hold created' },
        },
      },
    });

    // Increment reserved counts atomically.
    for (const [ticketTypeId, quantity] of merged) {
      await tx.ticketType.update({
        where: { id: ticketTypeId },
        data: { reservedCount: { increment: quantity } },
      });
    }

    return {
      bookingId: booking.id,
      reference: booking.bookingReference,
      expiresAt,
      pricing,
    };
  }, { timeout: 15_000 });
}
