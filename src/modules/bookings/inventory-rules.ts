/**
 * Inventory & sales-window validation — pure rules used by the booking service.
 * Actual atomic reservation happens in a DB transaction (see reservation.ts).
 */

export interface TicketTypeRules {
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
}

export interface EventSalesRules {
  isPublished: boolean;
  startAt: Date;
  /** Booking cutoff = event start (sales close at start time). */
  salesCutoffAt: Date;
}

export type InventoryCheckFailure =
  | { ok: false; reason: 'TICKET_INACTIVE'; message: string }
  | { ok: false; reason: 'SALES_NOT_STARTED'; message: string }
  | { ok: false; reason: 'SALES_CLOSED'; message: string }
  | { ok: false; reason: 'BELOW_MIN'; message: string }
  | { ok: false; reason: 'ABOVE_MAX'; message: string }
  | { ok: false; reason: 'INVALID_QUANTITY'; message: string }
  | { ok: false; reason: 'SOLD_OUT'; message: string }
  | { ok: false; reason: 'INSUFFICIENT_STOCK'; message: string };

export type InventoryCheck = { ok: true; available: number } | InventoryCheckFailure;

/** Units currently unavailable (sold + held). */
export function heldOrSold(t: TicketTypeRules): number {
  return t.soldCount + t.reservedCount;
}

/** Units still available to reserve right now. */
export function availableUnits(t: TicketTypeRules): number {
  return Math.max(0, t.totalInventory - heldOrSold(t));
}

/** Validate a requested quantity for one ticket type against all rules. */
export function checkTicketQuantity(
  t: TicketTypeRules,
  quantity: number,
  now: Date = new Date(),
): InventoryCheck {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return {
      ok: false,
      reason: 'INVALID_QUANTITY',
      message: `Quantity for ${t.name} must be a whole number greater than zero.`,
    };
  }
  if (!t.isActive) {
    return {
      ok: false,
      reason: 'TICKET_INACTIVE',
      message: `${t.name} is not on sale.`,
    };
  }
  if (now < t.salesStartAt) {
    return {
      ok: false,
      reason: 'SALES_NOT_STARTED',
      message: `Sales for ${t.name} have not started yet.`,
    };
  }
  if (now > t.salesEndAt) {
    return {
      ok: false,
      reason: 'SALES_CLOSED',
      message: `Sales for ${t.name} have closed.`,
    };
  }
  if (quantity < t.minPerOrder) {
    return {
      ok: false,
      reason: 'BELOW_MIN',
      message: `${t.name} requires at least ${t.minPerOrder} ticket(s).`,
    };
  }
  if (quantity > t.maxPerOrder) {
    return {
      ok: false,
      reason: 'ABOVE_MAX',
      message: `You can buy at most ${t.maxPerOrder} of ${t.name} per order.`,
    };
  }
  const available = availableUnits(t);
  if (available <= 0) {
    return { ok: false, reason: 'SOLD_OUT', message: `${t.name} is sold out.` };
  }
  if (quantity > available) {
    return {
      ok: false,
      reason: 'INSUFFICIENT_STOCK',
      message: `Only ${available} of ${t.name} left.`,
    };
  }
  return { ok: true, available };
}

/** Is the event open for bookings right now? */
export function isEventBookable(
  e: EventSalesRules,
  now: Date = new Date(),
): boolean {
  return e.isPublished && now <= e.salesCutoffAt;
}

/** Cancellation eligibility: confirmed booking, event not yet ended,
 *  within the cutoff window (default: cancel until 24h before start). */
export function canCancelBooking(params: {
  status: string;
  eventStartAt: Date;
  now?: Date;
  cutoffHours?: number;
}): { eligible: boolean; reason?: string } {
  const now = params.now ?? new Date();
  const cutoffHours = params.cutoffHours ?? 24;
  if (params.status !== 'CONFIRMED') {
    return { eligible: false, reason: 'Only confirmed bookings can be cancelled.' };
  }
  const deadline = new Date(
    params.eventStartAt.getTime() - cutoffHours * 60 * 60 * 1000,
  );
  if (now > deadline) {
    return {
      eligible: false,
      reason: `Cancellation closed ${cutoffHours} hours before the event.`,
    };
  }
  return { eligible: true };
}
