import type { Metadata } from 'next';
import { requirePageRole } from '@/lib/page-guards';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { CheckInForm } from '@/components/organizer/check-in-form';
import { StatusBadge } from '@/components/events/status-badge';

export const metadata: Metadata = { title: 'Check-in' };

export default async function CheckInPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  await requirePageRole('ORGANIZER');
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/organizer/check-in');

  const { event } = await searchParams;
  const events = await prisma.event.findMany({
    where: { organizerId: user.id, status: 'PUBLISHED' },
    orderBy: { startAt: 'asc' },
    select: { slug: true, title: true },
  });
  const selected = event ?? events[0]?.slug;

  // Recent check-ins for this organizer.
  const recent = await prisma.ticket.findMany({
    where: {
      status: 'CHECKED_IN',
      bookingItem: { booking: { event: { slug: selected, organizerId: user.id } } },
    },
    orderBy: { checkedInAt: 'desc' },
    take: 12,
    select: {
      ticketCode: true,
      checkedInAt: true,
      bookingItem: { select: { booking: { select: { customerName: true } } } },
    },
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Ticket check-in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Scan or enter a ticket code. Check-in is exactly-once, even under concurrent attempts.
        </p>
      </div>

      {events.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">You have no published events to check in.</p>
          <ButtonLink />
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
          <div>
            <CheckInForm events={events.map((e) => ({ slug: e.slug, title: e.title }))} />
            <p className="mt-3 text-xs text-muted-foreground">
              Default event: <span className="font-mono">{selected}</span>
            </p>
          </div>
          <div className="rounded-lg border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Recent check-ins</h2>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No check-ins yet for this event.</p>
            ) : (
              <ul className="max-h-96 space-y-2 overflow-y-auto text-sm">
                {recent.map((t) => (
                  <li key={t.ticketCode} className="flex items-center justify-between gap-2 border-b pb-1.5 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs">{t.ticketCode}</p>
                      <p className="truncate text-xs text-muted-foreground">{t.bookingItem.booking.customerName}</p>
                    </div>
                    <StatusBadge status="CHECKED_IN" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ButtonLink() {
  return (
    <Link href="/organizer/events/new" className="mt-4 inline-flex h-10 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
      Create an event
    </Link>
  );
}
