import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/page-guards';
import { prisma } from '@/lib/prisma';
import { SettingsForm } from '@/components/admin/settings-form';

export const metadata: Metadata = { title: 'Settings' };

const KEYS = [
  'brandName',
  'supportEmail',
  'defaultCurrency',
  'bookingFeePerTicketMinor',
  'bookingFeePercent',
  'taxPercent',
  'cancellationCutoffHours',
  'checkoutHoldMinutes',
  'paymentMode',
];

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const rows = await prisma.platformSetting.findMany({
    where: { key: { in: KEYS } },
    orderBy: { key: 'asc' },
  });
  const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Platform settings</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Branding, fees and policies. Changes take effect on the next booking.
      </p>
      <div className="mt-6">
        <SettingsForm
          initial={KEYS.map((key) => ({
            key,
            value:
              settings[key] === undefined
                ? ''
                : typeof settings[key] === 'object'
                  ? JSON.stringify(settings[key])
                  : String(settings[key]),
          }))}
        />
      </div>
    </div>
  );
}
