/**
 * Money helpers — all monetary values are integer minor units (paise for INR).
 * Never use floating-point arithmetic for money.
 */

export type Minor = number;

/** Format a minor-unit amount for display: 150000 -> "₹1,500.00" */
export function formatMinor(amountMinor: Minor, currency = 'INR'): string {
  if (!Number.isInteger(amountMinor)) {
    throw new Error(`formatMinor: amount must be an integer, got ${amountMinor}`);
  }
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const major = Math.trunc(Math.abs(amountMinor)) / 100;
  const sign = amountMinor < 0 ? '-' : '';
  return `${sign}${symbol}${major.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

/**
 * Parse a user-entered major amount ("199", "1,499.50") into minor units.
 * Returns null when the input is not a valid amount.
 */
export function parseMajorToMinor(input: string): Minor | null {
  const cleaned = input.replace(/[\s,]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole = '0', frac = ''] = cleaned.split('.');
  const minor = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Convert minor units back to a major-unit number (display only, never for math). */
export function minorToMajor(amountMinor: Minor): number {
  return amountMinor / 100;
}
