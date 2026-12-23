import type { Metadata } from 'next';
import { requirePageRole } from '@/lib/page-guards';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { StatusBadge } from '@/components/events/status-badge';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'My events' };

export default async function OrganizerEventsPage() {
  await requirePageRole('ORGANIZER');
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/organizer/events');

  const events = await prisma.event.findMany({
    where: { organizerId: user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      category: { select: { name: true } },
      _count: { select: { ticketTypes: true, bookings: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">My events</h1>
          <p className="mt-1 text-sm text-muted-foreground">Create, edit and submit events for review.</p>
        </div>
        <Button asChild><Link href="/organizer/events/new">New event</Link></Button>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">Event</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-right">Tickets</th>
              <th className="px-4 py-3 text-right">Bookings</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {events.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No events yet.</td></tr>
            ) : (
              events.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3">
                    <Link href={`/organizer/events/${e.id}`} className="font-medium hover:underline">{e.title}</Link>
                    <p className="text-xs text-muted-foreground">{e.category.name} · {e.city}</p>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                  <td className="px-4 py-3 text-muted-foreground"><DateTimeDisplay startAt={e.startAt} timezone={e.timezone} /></td>
                  <td className="px-4 py-3 text-right tabular-nums">{e._count.ticketTypes}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{e._count.bookings}</td>
                  <td className="px-4 py-3 text-right">
                    <Button asChild variant="ghost" size="sm"><Link href={`/organizer/events/${e.id}`}>Edit</Link></Button>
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
