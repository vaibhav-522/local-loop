/**
 * Booking state machine — explicit allowed transitions only.
 * Every transition is recorded in BookingStatusHistory.
 */

export const BOOKING_STATUSES = [
  'PENDING',
  'AWAITING_PAYMENT',
  'CONFIRMED',
  'CANCELLED',
  'EXPIRED',
  'FAILED',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Allowed transitions:
 *  PENDING           -> AWAITING_PAYMENT, EXPIRED, CANCELLED, FAILED
 *  AWAITING_PAYMENT  -> CONFIRMED, FAILED, CANCELLED, EXPIRED
 *  CONFIRMED         -> CANCELLED (with refund)
 *  FAILED            -> AWAITING_PAYMENT (explicit retry only)
 *  EXPIRED, CANCELLED-> terminal
 */
const ALLOWED: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: ['AWAITING_PAYMENT', 'EXPIRED', 'CANCELLED', 'FAILED'],
  AWAITING_PAYMENT: ['CONFIRMED', 'FAILED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['CANCELLED'],
  FAILED: ['AWAITING_PAYMENT'],
  EXPIRED: [],
  CANCELLED: [],
};

export function canTransition(
  from: BookingStatus,
  to: BookingStatus,
): boolean {
  return ALLOWED[from].includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(from: BookingStatus, to: BookingStatus) {
    super(`Invalid booking status transition: ${from} -> ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

/** Throws unless the transition is legal. */
export function assertTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

/** Terminal states accept no further transitions. */
export function isTerminal(status: BookingStatus): boolean {
  return ALLOWED[status].length === 0;
}

/** A booking whose inventory hold is still live. */
export function isHoldActive(
  status: BookingStatus,
  expiresAt: Date | null,
  now: Date = new Date(),
): boolean {
  if (status !== 'PENDING' && status !== 'AWAITING_PAYMENT') return false;
  if (!expiresAt) return false;
  return expiresAt.getTime() > now.getTime();
}
