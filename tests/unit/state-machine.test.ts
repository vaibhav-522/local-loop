import { describe, expect, it } from 'vitest';
import {
  assertTransition,
  canTransition,
  isHoldActive,
  isTerminal,
  InvalidTransitionError,
} from '@/modules/bookings/state-machine';

describe('booking state machine', () => {
  it('allows the happy path PENDING → AWAITING_PAYMENT → CONFIRMED', () => {
    expect(canTransition('PENDING', 'AWAITING_PAYMENT')).toBe(true);
    expect(canTransition('AWAITING_PAYMENT', 'CONFIRMED')).toBe(true);
  });

  it('allows failure and cancellation paths', () => {
    expect(canTransition('AWAITING_PAYMENT', 'FAILED')).toBe(true);
    expect(canTransition('AWAITING_PAYMENT', 'CANCELLED')).toBe(true);
    expect(canTransition('PENDING', 'EXPIRED')).toBe(true);
    expect(canTransition('CONFIRMED', 'CANCELLED')).toBe(true);
  });

  it('permits explicit retry: FAILED → AWAITING_PAYMENT', () => {
    expect(canTransition('FAILED', 'AWAITING_PAYMENT')).toBe(true);
  });

  it('never allows reviving a cancelled or expired booking', () => {
    expect(canTransition('CANCELLED', 'CONFIRMED')).toBe(false);
    expect(canTransition('EXPIRED', 'CONFIRMED')).toBe(false);
    expect(canTransition('CANCELLED', 'AWAITING_PAYMENT')).toBe(false);
  });

  it('never confirms without a payment step', () => {
    expect(canTransition('PENDING', 'CONFIRMED')).toBe(false);
    expect(canTransition('FAILED', 'CONFIRMED')).toBe(false);
  });

  it('marks terminal states', () => {
    expect(isTerminal('CANCELLED')).toBe(true);
    expect(isTerminal('EXPIRED')).toBe(true);
    expect(isTerminal('CONFIRMED')).toBe(false);
  });

  it('assertTransition throws InvalidTransitionError on illegal moves', () => {
    expect(() => assertTransition('CONFIRMED', 'CONFIRMED')).toThrow(
      InvalidTransitionError,
    );
    expect(() => assertTransition('PENDING', 'CONFIRMED')).toThrow(
      InvalidTransitionError,
    );
    expect(() => assertTransition('PENDING', 'AWAITING_PAYMENT')).not.toThrow();
  });
});

describe('isHoldActive', () => {
  const now = new Date('2026-11-28T10:00:00Z');

  it('is active only for in-flight statuses before expiry', () => {
    expect(
      isHoldActive('AWAITING_PAYMENT', new Date('2026-11-28T10:15:00Z'), now),
    ).toBe(true);
    expect(
      isHoldActive('PENDING', new Date('2026-11-28T09:59:00Z'), now),
    ).toBe(false);
    expect(isHoldActive('CONFIRMED', null, now)).toBe(false);
    expect(isHoldActive('AWAITING_PAYMENT', null, now)).toBe(false);
  });
});
