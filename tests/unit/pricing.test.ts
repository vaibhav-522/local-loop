import { describe, expect, it } from 'vitest';
import {
  calculateOrderPrice,
  DEFAULT_FEE_CONFIG,
  type FeeConfig,
} from '@/modules/bookings/pricing';

const FEES: FeeConfig = {
  bookingFeePerTicketMinor: 500, // ₹5 flat per ticket
  bookingFeePercent: 2, // + 2% of subtotal
  taxPercent: 18,
};

describe('calculateOrderPrice', () => {
  it('computes subtotal from unit price × quantity', () => {
    const result = calculateOrderPrice(
      [
        {
          ticketName: 'General Admission',
          unitPriceMinor: 100_000,
          quantity: 2,
          lineTotalMinor: 200_000,
        },
      ],
      'INR',
      { ...FEES, bookingFeePercent: 0, taxPercent: 0 },
    );
    expect(result.subtotalMinor).toBe(200_000);
    expect(result.feeMinor).toBe(1_000); // 2 × ₹5
    expect(result.taxMinor).toBe(0);
    expect(result.totalMinor).toBe(201_000);
    expect(result.totalQuantity).toBe(2);
  });

  it('applies percentage fee and tax on (subtotal - discount + fee)', () => {
    const result = calculateOrderPrice(
      [
        {
          ticketName: 'VIP',
          unitPriceMinor: 50_000,
          quantity: 4,
          lineTotalMinor: 200_000,
        },
      ],
      'INR',
      FEES,
      10_000, // ₹100 discount
    );
    expect(result.subtotalMinor).toBe(200_000);
    expect(result.discountMinor).toBe(10_000);
    // flat: 4 × 500 = 2000; percent: round(200000 × 2/100) = 4000 → fee = 6000
    expect(result.feeMinor).toBe(6_000);
    const taxable = 200_000 - 10_000 + 6_000; // 196_000
    expect(result.taxMinor).toBe(Math.round(196_000 * 0.18));
    expect(result.totalMinor).toBe(taxable + result.taxMinor);
  });

  it('never lets the discount exceed the subtotal', () => {
    const result = calculateOrderPrice(
      [{ ticketName: 'GA', unitPriceMinor: 1000, quantity: 1, lineTotalMinor: 1000 }],
      'INR',
      { bookingFeePerTicketMinor: 0, bookingFeePercent: 0, taxPercent: 0 },
      999_999,
    );
    expect(result.discountMinor).toBe(1000);
    expect(result.totalMinor).toBe(0);
  });

  it('keeps fully free orders at zero (no fees on free-entry events)', () => {
    const result = calculateOrderPrice(
      [{ ticketName: 'Free Pass', unitPriceMinor: 0, quantity: 3, lineTotalMinor: 0 }],
      'INR',
      DEFAULT_FEE_CONFIG,
    );
    expect(result.subtotalMinor).toBe(0);
    expect(result.feeMinor).toBe(0);
    expect(result.taxMinor).toBe(0);
    expect(result.totalMinor).toBe(0);
    expect(result.totalQuantity).toBe(3);
  });

  it('rejects a mismatched line total (server recomputes, never trusts)', () => {
    expect(() =>
      calculateOrderPrice(
        [{ ticketName: 'X', unitPriceMinor: 1000, quantity: 2, lineTotalMinor: 1500 }],
        'INR',
      ),
    ).toThrow();
  });

  it('rejects non-integer or non-positive quantities', () => {
    expect(() =>
      calculateOrderPrice(
        [{ ticketName: 'X', unitPriceMinor: 1000, quantity: 0, lineTotalMinor: 0 }],
        'INR',
      ),
    ).toThrow();
    expect(() =>
      calculateOrderPrice(
        [{ ticketName: 'X', unitPriceMinor: 1000, quantity: 1.5, lineTotalMinor: 1500 }],
        'INR',
      ),
    ).toThrow();
  });

  it('sums multiple ticket types', () => {
    const result = calculateOrderPrice(
      [
        { ticketName: 'GA', unitPriceMinor: 100_000, quantity: 2, lineTotalMinor: 200_000 },
        { ticketName: 'VIP', unitPriceMinor: 250_000, quantity: 1, lineTotalMinor: 250_000 },
      ],
      'INR',
      { bookingFeePerTicketMinor: 500, bookingFeePercent: 0, taxPercent: 0 },
    );
    expect(result.subtotalMinor).toBe(450_000);
    expect(result.totalQuantity).toBe(3);
    expect(result.feeMinor).toBe(1500);
    expect(result.totalMinor).toBe(451_500);
  });
});
