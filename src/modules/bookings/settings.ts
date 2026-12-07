import { prisma } from '@/lib/prisma';
import { DEFAULT_FEE_CONFIG, type FeeConfig } from '@/modules/bookings/pricing';

/** Runtime settings relevant to booking/checkout, loaded from PlatformSetting. */
export interface BookingSettings extends FeeConfig {
  brandName: string;
  supportEmail: string;
  defaultCurrency: string;
  cancellationCutoffHours: number;
  checkoutHoldMinutes: number;
}

const DEFAULTS: BookingSettings = {
  ...DEFAULT_FEE_CONFIG,
  brandName: 'Ticket Booking',
  supportEmail: 'support@localloop.test',
  defaultCurrency: 'INR',
  cancellationCutoffHours: 24,
  checkoutHoldMinutes: 15,
};

function asInteger(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)
    ? value
    : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

/** Load booking settings with safe fallbacks so a missing/bad row never blocks checkout. */
export async function getBookingSettings(): Promise<BookingSettings> {
  const rows = await prisma.platformSetting.findMany({
    where: {
      key: {
        in: [
          'brandName',
          'supportEmail',
          'defaultCurrency',
          'bookingFeePerTicketMinor',
          'bookingFeePercent',
          'taxPercent',
          'cancellationCutoffHours',
          'checkoutHoldMinutes',
        ],
      },
    },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const raw = (k: string) => map.get(k);

  return {
    brandName: asString(raw('brandName'), DEFAULTS.brandName),
    supportEmail: asString(raw('supportEmail'), DEFAULTS.supportEmail),
    defaultCurrency: asString(raw('defaultCurrency'), DEFAULTS.defaultCurrency),
    bookingFeePerTicketMinor: Math.max(
      0,
      asInteger(raw('bookingFeePerTicketMinor'), DEFAULTS.bookingFeePerTicketMinor),
    ),
    bookingFeePercent: Math.min(
      100,
      Math.max(0, asInteger(raw('bookingFeePercent'), DEFAULTS.bookingFeePercent)),
    ),
    taxPercent: Math.min(100, Math.max(0, asInteger(raw('taxPercent'), DEFAULTS.taxPercent))),
    cancellationCutoffHours: Math.max(
      0,
      asInteger(raw('cancellationCutoffHours'), DEFAULTS.cancellationCutoffHours),
    ),
    checkoutHoldMinutes: Math.max(
      1,
      asInteger(raw('checkoutHoldMinutes'), DEFAULTS.checkoutHoldMinutes),
    ),
  };
}
