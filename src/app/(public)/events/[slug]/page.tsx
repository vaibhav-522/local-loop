import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { StatusBadge } from '@/components/events/status-badge';
import { PriceDisplay } from '@/components/events/price-display';
import { EventPoster } from '@/components/events/event-poster';
import { EventGrid } from '@/components/events/event-grid';
import { listRelatedEvents } from '@/modules/events/list-events';
import { Badge } from '@/components/ui/badge';

interface EventDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: EventDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await prisma.event.findFirst({
    where: { slug, status: 'PUBLISHED', publishedAt: { not: null } },
    select: { title: true },
  });
  return {
    title: event ? event.title : 'Event not found',
    description: event
      ? 'Ticket Booking event details — tickets, date, venue and booking.'
      : undefined,
  };
}

export default async function EventDetailPage({
  params,
}: EventDetailPageProps) {
  const { slug } = await params;

  const event = await prisma.event.findFirst({
    where: { slug, status: 'PUBLISHED', publishedAt: { not: null } },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      organizer: { select: { id: true, name: true, email: true, image: true } },
      ticketTypes: { orderBy: { priceMinor: 'asc' } },
    },
  });

  if (!event) notFound();

  const user = await getSessionUser();

  const ownHolds = new Map<string, number>();
  if (user) {
    const holdBookings = await prisma.booking.findMany({
      where: {
        userId: user.id,
        eventId: event.id,
        status: { in: ['PENDING', 'AWAITING_PAYMENT'] },
      },
      select: { items: { select: { ticketTypeId: true, quantity: true } } },
    });
    for (const b of holdBookings) {
      for (const it of b.items) {
        ownHolds.set(it.ticketTypeId, (ownHolds.get(it.ticketTypeId) ?? 0) + it.quantity);
      }
    }
  }

  const now = new Date();
  const lastTicket = event.ticketTypes[event.ticketTypes.length - 1];
  const eventClosed = lastTicket
    ? now > new Date(lastTicket.salesEndAt)
    : true;

  const related = await listRelatedEvents(event.id, event.category.id, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link
        href="/events"
        className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        ← All events
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="sticky top-24 h-fit">
          <EventPoster
            src={event.posterUrl}
            alt={`${event.title} poster`}
            slug={event.slug}
            className="rounded-lg shadow-md"
          />
        </div>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {event.category ? (
              <Badge
                variant="secondary"
                className="bg-brand-50 text-brand-700 hover:bg-brand-50"
              >
                {event.category.name}
              </Badge>
            ) : null}
            {event.isFeatured ? <Badge>Featured</Badge> : null}
            <StatusBadge status={event.status} />
          </div>

          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{event.title}</h1>
            <div className="mt-3 space-y-2 text-sm text-muted-foreground">
              <DateTimeDisplay
                startAt={event.startAt}
                endAt={event.endAt}
                timezone={event.timezone}
                mode="full"
              />
              <p>
                {event.venueName}, {event.address}
              </p>
              <p>{event.city}</p>
            </div>
          </div>

          <div className="grid gap-2 rounded-lg border bg-card p-4 sm:grid-cols-2">
            {event.ageRestriction ? (
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Age restriction
                </dt>
                <dd className="mt-0.5 text-sm font-medium">{event.ageRestriction}</dd>
              </div>
            ) : null}
            {event.accessibilityInfo ? (
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Accessibility
                </dt>
                <dd className="mt-0.5 text-sm font-medium">{event.accessibilityInfo}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Organizer
              </dt>
              <dd className="mt-0.5 text-sm font-medium">{event.organizer.name}</dd>
            </div>
            <div className={event.ageRestriction || event.accessibilityInfo ? '' : 'sm:col-span-2'}>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Cancellation policy
              </dt>
              <dd className="mt-0.5 text-sm font-medium">{event.cancellationPolicy}</dd>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-semibold">Description</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {event.description}
            </p>
          </div>

          {eventClosed ? (
            <div className="rounded-lg border border-warning/40 bg-warning/15 p-4">
              <p className="font-medium text-warning-foreground">Sales are closed for this event.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                This event has ended or its ticket sales window is closed. Bookings can no longer be
                created.
              </p>
            </div>
          ) : null}

          <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Tickets available</p>
              <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                {event.ticketTypes.map((t) => {
                  const remaining = Math.max(
                    0,
                    t.totalInventory - t.soldCount - t.reservedCount - (ownHolds.get(t.id) ?? 0),
                  );
                  const soldOut = remaining <= 0;
                  const overSold = t.soldCount + t.reservedCount > t.totalInventory;
                  return (
                    <li key={t.id} className="flex items-baseline justify-between gap-2">
                      <span>
                        {t.name}{' '}
                        <span className="text-xs text-muted-foreground">
                          (max {t.maxPerOrder} per order)
                        </span>
                      </span>
                      <span className={soldOut || overSold ? 'font-medium text-destructive' : 'tabular-nums'}>
                        {soldOut || overSold ? (
                          <>Sold out</>
                        ) : t.priceMinor === 0 ? (
                          'Free'
                        ) : (
                          <>{remaining} left</>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="text-right">
                <p className="text-xs text-muted-foreground">From</p>
                <PriceDisplay fromMinor={event.minPriceMinor} className="text-xl" />
              </div>
              <Link
                href={`/checkout/${event.slug}`}
                className="inline-flex h-12 items-center rounded-md bg-brand-600 px-6 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
              >
                {eventClosed ? 'Event over' : 'Book tickets'}
              </Link>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Booking closes at the event start time. Payments are simulated — no real money is
            charged.
          </p>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-16" aria-label="Related events">
          <h2 className="mb-4 text-xl font-semibold tracking-tight">Related events</h2>
          <EventGrid events={related} />
        </section>
      ) : null}
    </div>
  );
}
