import { describe, expect, it } from 'vitest';
import {
  availableUnits,
  canCancelBooking,
  checkTicketQuantity,
  isEventBookable,
  type TicketTypeRules,
} from '@/modules/bookings/inventory-rules';

const NOW = new Date('2026-11-28T10:00:00Z');

function ticket(overrides: Partial<TicketTypeRules> = {}): TicketTypeRules {
  return {
    id: 't1',
    name: 'General Admission',
    priceMinor: 100_000,
    isActive: true,
    totalInventory: 10,
    soldCount: 4,
    reservedCount: 1,
    minPerOrder: 1,
    maxPerOrder: 5,
    salesStartAt: new Date('2026-11-01T00:00:00Z'),
    salesEndAt: new Date('2026-12-31T00:00:00Z'),
    ...overrides,
  };
}

describe('availableUnits', () => {
  it('subtracts sold and reserved from inventory', () => {
    expect(availableUnits(ticket())).toBe(5);
  });
  it('never goes negative', () => {
    expect(availableUnits(ticket({ soldCount: 12, reservedCount: 3 }))).toBe(0);
  });
});

describe('checkTicketQuantity', () => {
  it('accepts a valid quantity inside all limits', () => {
    expect(checkTicketQuantity(ticket(), 3, NOW)).toEqual({ ok: true, available: 5 });
  });

  it('rejects non-integer and non-positive quantities', () => {
    expect(checkTicketQuantity(ticket(), 0, NOW).ok).toBe(false);
    expect(checkTicketQuantity(ticket(), -2, NOW).ok).toBe(false);
    expect(checkTicketQuantity(ticket(), 1.5, NOW).ok).toBe(false);
  });

  it('rejects inactive ticket types', () => {
    const r = checkTicketQuantity(ticket({ isActive: false }), 1, NOW);
    expect(r).toMatchObject({ ok: false, reason: 'TICKET_INACTIVE' });
  });

  it('enforces the sales window', () => {
    const early = checkTicketQuantity(
      ticket({ salesStartAt: new Date('2026-12-01T00:00:00Z') }),
      1,
      NOW,
    );
    expect(early).toMatchObject({ ok: false, reason: 'SALES_NOT_STARTED' });

    const late = checkTicketQuantity(
      ticket({ salesEndAt: new Date('2026-11-20T00:00:00Z') }),
      1,
      NOW,
    );
    expect(late).toMatchObject({ ok: false, reason: 'SALES_CLOSED' });
  });

  it('enforces min/max per order', () => {
    expect(checkTicketQuantity(ticket(), 0, NOW)).toMatchObject({
      ok: false,
      reason: 'INVALID_QUANTITY',
    });
    const below = checkTicketQuantity(ticket({ minPerOrder: 2 }), 1, NOW);
    expect(below).toMatchObject({ ok: false, reason: 'BELOW_MIN' });
    const above = checkTicketQuantity(ticket(), 6, NOW);
    expect(above).toMatchObject({ ok: false, reason: 'ABOVE_MAX' });
  });

  it('rejects when sold out', () => {
    const r = checkTicketQuantity(ticket({ soldCount: 10, reservedCount: 0 }), 1, NOW);
    expect(r).toMatchObject({ ok: false, reason: 'SOLD_OUT' });
  });

  it('rejects when stock is short of the request', () => {
    // available = 5, ask for 5 with min 1 → ok; but with 4 available → fails
    expect(checkTicketQuantity(ticket(), 5, NOW).ok).toBe(true);
    const r = checkTicketQuantity(ticket({ soldCount: 6, reservedCount: 0 }), 5, NOW);
    expect(r).toMatchObject({ ok: false, reason: 'INSUFFICIENT_STOCK' });
  });
});

describe('isEventBookable', () => {
  it('requires published status and a future cutoff', () => {
    expect(
      isEventBookable(
        {
          isPublished: true,
          startAt: new Date('2026-12-01T18:00:00Z'),
          salesCutoffAt: new Date('2026-12-01T18:00:00Z'),
        },
        NOW,
      ),
    ).toBe(true);
    expect(
      isEventBookable(
        {
          isPublished: false,
          startAt: new Date('2026-12-01T18:00:00Z'),
          salesCutoffAt: new Date('2026-12-01T18:00:00Z'),
        },
        NOW,
      ),
    ).toBe(false);
    expect(
      isEventBookable(
        {
          isPublished: true,
          startAt: new Date('2026-11-28T09:00:00Z'),
          salesCutoffAt: new Date('2026-11-28T09:00:00Z'),
        },
        NOW,
      ),
    ).toBe(false);
  });
});

describe('canCancelBooking', () => {
  const start = new Date('2026-12-05T18:00:00Z');

  it('allows cancellation of a confirmed booking beyond the cutoff', () => {
    expect(canCancelBooking({ status: 'CONFIRMED', eventStartAt: start, now: NOW })).toEqual({
      eligible: true,
    });
  });

  it('rejects non-confirmed bookings', () => {
    expect(
      canCancelBooking({ status: 'PENDING', eventStartAt: start, now: NOW }).eligible,
    ).toBe(false);
    expect(
      canCancelBooking({ status: 'CANCELLED', eventStartAt: start, now: NOW }).eligible,
    ).toBe(false);
  });

  it('rejects inside the 24h cutoff window', () => {
    const r = canCancelBooking({
      status: 'CONFIRMED',
      eventStartAt: start,
      now: new Date('2026-12-05T10:00:00Z'), // 8h before start
    });
    expect(r.eligible).toBe(false);
    expect(r.reason).toMatch(/Cancellation closed/);
  });
});
