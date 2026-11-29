import type { Metadata } from 'next';
import { requirePageRole } from '@/lib/page-guards';
import Link from 'next/link';
import { CalendarPlus, ScanLine } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { StatusBadge } from '@/components/events/status-badge';
import { Button } from '@/components/ui/button';
import { DateTimeDisplay } from '@/components/ui/date-time-display';

export const metadata: Metadata = { title: 'Organizer dashboard' };

export default async function OrganizerHomePage() {
  await requirePageRole('ORGANIZER');
  const user = (await getSessionUser())!;

  const [events, checkedIn, totalTickets] = await Promise.all([
    prisma.event.findMany({
      where: { organizerId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { _count: { select: { ticketTypes: true, bookings: true } } },
    }),
    prisma.ticket.count({
      where: { status: 'CHECKED_IN', bookingItem: { booking: { event: { organizerId: user.id } } } },
    }),
    prisma.ticket.count({
      where: { status: 'ISSUED', bookingItem: { booking: { event: { organizerId: user.id } } } },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Organizer overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your events, tickets and on-site check-in.
          </p>
        </div>
        <Button asChild>
          <Link href="/organizer/events/new">
            <CalendarPlus aria-hidden /> New event
          </Link>
        </Button>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Events" value={events.length} />
        <Stat label="Tickets issued" value={totalTickets} />
        <Stat label="Checked in" value={checkedIn} />
      </div>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your events</h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/organizer/events">View all →</Link>
          </Button>
        </div>
        {events.length === 0 ? (
          <div className="rounded-lg border bg-card p-8 text-center">
            <p className="text-sm text-muted-foreground">You haven&apos;t created any events yet.</p>
            <Button asChild className="mt-4">
              <Link href="/organizer/events/new">Create your first event</Link>
            </Button>
          </div>
        ) : (
          <ul className="space-y-3">
            {events.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/organizer/events/${e.id}`} className="font-semibold hover:underline">
                      {e.title}
                    </Link>
                    <StatusBadge status={e.status} />
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    <DateTimeDisplay startAt={e.startAt} timezone={e.timezone} />
                    <p>
                      {e.city} · {e._count.ticketTypes} ticket type(s) · {e._count.bookings} booking(s)
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/organizer/check-in?event=${e.slug}`}>
                    <ScanLine aria-hidden /> Check-in
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
