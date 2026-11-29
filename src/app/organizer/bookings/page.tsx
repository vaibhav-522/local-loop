import type { Metadata } from 'next';
import { requirePageRole } from '@/lib/page-guards';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { listOrganizerBookings } from '@/modules/tickets/check-in-action';
import { StatusBadge } from '@/components/events/status-badge';
import { CurrencyDisplay } from '@/components/ui/currency-display';

export const metadata: Metadata = { title: 'Organizer bookings' };

export default async function OrganizerBookingsPage() {
  await requirePageRole('ORGANIZER');
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/organizer/bookings');
  const bookings = await listOrganizerBookings();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Bookings</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Orders placed for your events (most recent first).
      </p>

      <div className="mt-6 overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">Reference</th>
              <th className="px-4 py-3 text-left">Event</th>
              <th className="px-4 py-3 text-left">Customer</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {bookings.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No bookings yet.</td></tr>
            ) : (
              bookings.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-mono text-xs">{b.bookingReference}</td>
                  <td className="px-4 py-3">
                    <Link href={`/events/${b.event.slug}`} className="hover:underline">{b.event.title}</Link>
                    <p className="text-xs text-muted-foreground">
                      {b.items.reduce((n, i) => n + i.quantity, 0)} ticket(s)
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {b.customerName}
                    <p className="text-xs text-muted-foreground">{b.customerEmail}</p>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <CurrencyDisplay amountMinor={b.totalMinor} currency={b.currency} freeLabel="₹0.00" />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
