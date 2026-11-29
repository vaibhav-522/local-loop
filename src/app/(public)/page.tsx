import type { Metadata } from 'next';
import Link from 'next/link';
import { Search, Ticket, CalendarDays, QrCode, MapPin, ArrowRight } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { listEvents } from '@/modules/events/list-events';
import { cardSelect, toEventCard } from '@/modules/events/queries';
import { EventCarousel } from '@/components/events/event-carousel';
import { CategoryNavigation } from '@/components/events/category-navigation';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Discover local events with LocalLoop',
  description:
    'Find live music, comedy, food fests and workshops near you, book in seconds, and carry your tickets as scannable QR codes.',
};

const HOW_IT_WORKS = [
  {
    icon: Search,
    title: 'Discover',
    text: 'Search local events by city, category, date and price — every listing is a real published event.',
  },
  {
    icon: Ticket,
    title: 'Book',
    text: 'Pick your tickets, hold them for a few minutes and pay through the simulated gateway. No real money moves.',
  },
  {
    icon: QrCode,
    title: 'Scan',
    text: 'Each attendee gets their own QR ticket. Organizers check people in at the door — exactly once.',
  },
] as const;

export default async function HomePage() {
  const [featuredRows, upcoming, categories, cities] = await Promise.all([
    prisma.event.findMany({
      where: { status: 'PUBLISHED', publishedAt: { not: null }, isFeatured: true },
      orderBy: { startAt: 'asc' },
      take: 8,
      select: cardSelect,
    }),
    listEvents({ price: 'all', sort: 'soonest', page: 1 }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { name: true, slug: true, imageUrl: true },
    }),
    prisma.event.findMany({
      where: { status: 'PUBLISHED' },
      distinct: ['city'],
      orderBy: { city: 'asc' },
      select: { city: true },
    }),
  ]);

  const featuredEvents = featuredRows.map(toEventCard);
  const soonEvents = upcoming.events.slice(0, 8);

  return (
    <div className="space-y-16 pb-16">
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 to-background">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
              Live in Pune &amp; Mumbai — payments are simulated
            </span>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
              Discover local events with LocalLoop
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">
              Find live music, comedy, food fests and workshops near you, book in seconds, and
              carry your tickets as scannable QR codes.
            </p>

            {/* Quick search: GET form straight into the server-filtered listing. */}
            <form
              method="get"
              action="/events"
              className="mx-auto mt-8 flex max-w-md gap-2"
              role="search"
            >
              <label htmlFor="home-search" className="sr-only">
                Search events
              </label>
              <input
                id="home-search"
                type="search"
                name="q"
                placeholder="Title, venue, city…"
                className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <Button type="submit" className="h-11 shrink-0">
                <Search className="mr-1.5 size-4" aria-hidden /> Search
              </Button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg">
                <Link href="/events">
                  Browse events <ArrowRight className="ml-1.5 size-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/register">Organize an event</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Browse by category</h2>
          <Link href="/categories" className="text-sm font-medium text-brand-600 hover:underline">
            All categories →
          </Link>
        </div>
        <CategoryNavigation categories={categories} />
      </section>

      {/* Featured events */}
      {featuredEvents.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <EventCarousel
            events={featuredEvents}
            title="Featured events"
            href="/events"
            hrefLabel="View all"
          />
        </section>
      ) : null}

      {/* Happening soon */}
      <section className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
        <EventCarousel
          events={soonEvents}
          title="Happening soon"
          href="/events?sort=soonest"
          hrefLabel="View all"
        />
        {soonEvents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No published events yet — check back soon.
          </p>
        ) : null}
      </section>

      {/* Cities */}
      <section className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Events by city</h2>
          <Link href="/cities" className="text-sm font-medium text-brand-600 hover:underline">
            All cities →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {cities.map((c) => (
            <Link
              key={c.city}
              href={`/cities/${c.city.toLowerCase()}`}
              className="group rounded-lg border bg-card p-5 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex items-center gap-2 text-lg font-semibold group-hover:text-brand-700">
                <MapPin className="size-4 text-brand-600" aria-hidden />
                {c.city}
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">Local events →</span>
            </Link>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-t bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="text-center text-xl font-semibold tracking-tight sm:text-2xl">
            How LocalLoop works
          </h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            {HOW_IT_WORKS.map((step, i) => (
              <div key={step.title} className="rounded-lg border bg-card p-5 shadow-sm">
                <span className="flex size-10 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <step.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-3 font-semibold">
                  {i + 1}. {step.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" aria-hidden />
            Payments are simulated — no card details are ever collected.
          </p>
        </div>
      </section>
    </div>
  );
}
