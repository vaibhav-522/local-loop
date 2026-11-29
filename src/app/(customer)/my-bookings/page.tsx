import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Ticket } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { listMyBookings } from '@/modules/bookings/queries';
import { StatusBadge } from '@/components/events/status-badge';
import { CurrencyDisplay } from '@/components/ui/currency-display';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { EventPoster } from '@/components/events/event-poster';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'My bookings' };

export default async function MyBookingsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/my-bookings');

  const bookings = await listMyBookings(user.id);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">My bookings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          All your ticket reservations and their current status.
        </p>
      </div>

      {bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="When you book tickets for an event, they'll appear here."
          actionLabel="Discover events"
          actionHref="/events"
        />
      ) : (
        <ul className="space-y-4">
          {bookings.map((b) => (
            <li
              key={b.id}
              className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm sm:flex-row sm:items-center"
            >
              <EventPoster
                src={b.event.posterUrl}
                alt={`${b.event.title} poster`}
                slug={b.event.slug}
                className="h-28 w-full shrink-0 rounded-md object-cover sm:w-40"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/events/${b.event.slug}`}
                    className="font-semibold hover:text-brand-600 hover:underline"
                  >
                    {b.event.title}
                  </Link>
                  <StatusBadge status={b.status} />
                </div>
                <div className="text-sm text-muted-foreground">
                  <DateTimeDisplay startAt={b.event.startAt} timezone={b.event.timezone} />
                  <p>
                    {b.event.venueName}, {b.event.city}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Ref: <span className="font-mono">{b.bookingReference}</span> ·{' '}
                  {b.items.reduce((n, i) => n + i.quantity, 0)} ticket(s) ·{' '}
                  <CurrencyDisplay amountMinor={b.totalMinor} currency={b.currency} />
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/my-bookings/${b.bookingReference}`}>
                    <Ticket aria-hidden /> Details
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
