import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/page-guards';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { StatusBadge } from '@/components/events/status-badge';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { ModerationForm } from '@/components/admin/moderation-form';

export const metadata: Metadata = { title: 'Event moderation' };

export default async function ModerationPage() {
  await requireAdminPage();
  const events = await prisma.event.findMany({
    where: { status: { in: ['SUBMITTED', 'REJECTED', 'UNPUBLISHED', 'PUBLISHED'] } },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 60,
    include: {
      organizer: { select: { name: true, email: true } },
      category: { select: { name: true } },
      _count: { select: { ticketTypes: true } },
    },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Event moderation</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Approve, reject, unpublish or cancel submitted events. Every decision is audited.
      </p>

      <div className="mt-6 space-y-4">
        {events.length === 0 ? (
          <p className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
            No events to moderate.
          </p>
        ) : (
          events.map((e) => (
            <div key={e.id} className="flex flex-col gap-4 rounded-lg border bg-card p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/events/${e.slug}`} className="font-semibold hover:underline">{e.title}</Link>
                  <StatusBadge status={e.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {e.category.name} · {e.city} · by {e.organizer.name} ({e.organizer.email})
                </p>
                <div className="text-xs text-muted-foreground">
                  <DateTimeDisplay startAt={e.startAt} timezone={e.timezone} />
                  <p>{e._count.ticketTypes} ticket type(s)</p>
                </div>
                {e.rejectionReason ? (
                  <p className="text-xs text-destructive">Rejection reason: {e.rejectionReason}</p>
                ) : null}
              </div>
              <ModerationForm eventId={e.id} status={e.status} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
