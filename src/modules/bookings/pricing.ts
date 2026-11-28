/**
 * Booking pricing — pure functions, integer paise only.
 * All fees/taxes come from server-side PlatformSetting values, never the browser.
 */

import type { Minor } from '@/lib/money';

export interface FeeConfig {
  /** Flat platform booking fee per ticket, in paise. */
  bookingFeePerTicketMinor: Minor;
  /** Booking fee as a percentage of subtotal (0–100). Applied on top of flat fee. */
  bookingFeePercent: number;
  /** Tax percentage applied to (subtotal + fee), 0–100. */
  taxPercent: number;
}

export const DEFAULT_FEE_CONFIG: FeeConfig = {
  bookingFeePerTicketMinor: 500, // ₹5.00 per ticket
  bookingFeePercent: 0,
  taxPercent: 18,
};

export interface PricingLine {
  ticketName: string;
  unitPriceMinor: Minor;
  quantity: number;
  lineTotalMinor: Minor;
}

export interface PricingResult {
  lines: PricingLine[];
  subtotalMinor: Minor;
  feeMinor: Minor;
  taxMinor: Minor;
  discountMinor: Minor;
  totalMinor: Minor;
  totalQuantity: number;
  currency: string;
}

function assertInteger(what: string, value: number): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${what} must be an integer minor unit, got ${value}`);
  }
}

/**
 * Calculate the full order price server-side from stored ticket prices.
 * @param lines - ticket prices/quantities as loaded from the DB
 * @param currency - ISO 4217 code
 * @param feeConfig - from PlatformSetting (server-side)
 * @param discountMinor - optional validated discount, paise
 */
export function calculateOrderPrice(
  lines: PricingLine[],
  currency: string,
  feeConfig: FeeConfig = DEFAULT_FEE_CONFIG,
  discountMinor: Minor = 0,
): PricingResult {
  assertInteger('discountMinor', discountMinor);
  if (discountMinor < 0) throw new Error('discountMinor cannot be negative');

  let subtotal = 0;
  let totalQuantity = 0;
  for (const line of lines) {
    assertInteger('unitPriceMinor', line.unitPriceMinor);
    if (line.unitPriceMinor < 0) throw new Error('unitPriceMinor cannot be negative');
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new Error(`quantity must be a positive integer, got ${line.quantity}`);
    }
    const expected = line.unitPriceMinor * line.quantity;
    if (line.lineTotalMinor !== expected) {
      throw new Error('lineTotalMinor does not match unitPrice * quantity');
    }
    subtotal += expected;
    totalQuantity += line.quantity;
  }

  const flatFee = feeConfig.bookingFeePerTicketMinor * totalQuantity;
  const percentFee = Math.round((subtotal * feeConfig.bookingFeePercent) / 100);
  const fee = flatFee + percentFee;
  const discount = Math.min(discountMinor, subtotal); // discount never exceeds subtotal

  // Fully free orders (e.g. free-entry events) carry no fees or tax.
  if (subtotal === 0) {
    return {
      lines,
      subtotalMinor: 0,
      feeMinor: 0,
      taxMinor: 0,
      discountMinor: 0,
      totalMinor: 0,
      totalQuantity,
      currency,
    };
  }

  const taxable = subtotal - discount + fee;
  const tax = Math.round((taxable * feeConfig.taxPercent) / 100);
  const total = taxable + tax;

  return {
    lines,
    subtotalMinor: subtotal,
    feeMinor: fee,
    taxMinor: tax,
    discountMinor: discount,
    totalMinor: total,
    totalQuantity,
    currency,
  };
}
