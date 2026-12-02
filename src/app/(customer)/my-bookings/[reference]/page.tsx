import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { getMyBooking } from '@/modules/bookings/queries';
import { canCancelBooking } from '@/modules/bookings/inventory-rules';
import { getBookingSettings } from '@/modules/bookings/settings';
import { StatusBadge } from '@/components/events/status-badge';
import { CurrencyDisplay } from '@/components/ui/currency-display';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { CancelBookingButton } from '@/components/booking/cancel-booking-button';

export const metadata: Metadata = { title: 'Booking details' };

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/my-bookings');

  const { reference } = await params;
  const booking = await getMyBooking(user.id, reference);
  if (!booking) notFound();

  const settings = await getBookingSettings();
  const cancelEligibility = canCancelBooking({
    status: booking.status,
    eventStartAt: booking.event.startAt,
    cutoffHours: settings.cancellationCutoffHours,
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link
        href="/my-bookings"
        className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        ← My bookings
      </Link>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Booking details</h1>
          <p className="mt-1 font-mono text-sm text-muted-foreground">{booking.bookingReference}</p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="rounded-lg border bg-card p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Event</h2>
            <Link
              href={`/events/${booking.event.slug}`}
              className="text-lg font-medium hover:text-brand-600 hover:underline"
            >
              {booking.event.title}
            </Link>
            <div className="mt-2 space-y-1 text-sm text-muted-foreground">
              <DateTimeDisplay
                startAt={booking.event.startAt}
                timezone={booking.event.timezone}
                mode="full"
              />
              <p>
                {booking.event.venueName}, {booking.event.city}
              </p>
            </div>
          </section>

          <section className="rounded-lg border bg-card p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Tickets</h2>
            <ul className="space-y-2 text-sm">
              {booking.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3">
                  <span>
                    {item.ticketNameSnapshot} <span className="text-muted-foreground">× {item.quantity}</span>
                  </span>
                  <span className="tabular-nums">
                    <CurrencyDisplay
                      amountMinor={item.lineTotalMinor}
                      currency={booking.currency}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {booking.payments.length > 0 ? (
            <section className="rounded-lg border bg-card p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Payment</h2>
              <div className="text-sm text-muted-foreground">
                Mode: simulated · Status:{' '}
                {booking.payments[0] ? (
                  <>
                    <StatusBadge status={booking.payments[0].status} /> · Ref:{' '}
                    <span className="font-mono">{booking.payments[0].transactionReference}</span>
                  </>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <div className="rounded-lg border bg-card p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd><CurrencyDisplay amountMinor={booking.subtotalMinor} currency={booking.currency} freeLabel="₹0.00" /></dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Fee</dt>
                <dd><CurrencyDisplay amountMinor={booking.feeMinor} currency={booking.currency} freeLabel="₹0.00" /></dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Tax</dt>
                <dd><CurrencyDisplay amountMinor={booking.taxMinor} currency={booking.currency} freeLabel="₹0.00" /></dd>
              </div>
              <div className="flex justify-between border-t pt-2 font-semibold">
                <dt>Total paid</dt>
                <dd><CurrencyDisplay amountMinor={booking.totalMinor} currency={booking.currency} freeLabel="₹0.00" /></dd>
              </div>
            </dl>
          </div>

          {cancelEligibility.eligible ? (
            <CancelBookingButton
              bookingReference={booking.bookingReference}
              bookingId={booking.id}
            />
          ) : booking.status === 'CONFIRMED' ? (
            <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
              {cancelEligibility.reason}
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
