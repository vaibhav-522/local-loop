import type { Metadata } from 'next';
import { requirePageRole } from '@/lib/page-guards';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { requireOwner } from '@/lib/permissions';
import { StatusBadge } from '@/components/events/status-badge';
import { Button } from '@/components/ui/button';
import { CurrencyDisplay } from '@/components/ui/currency-display';
import { EventForm, toLocalInput, type EventFormInput } from '@/components/organizer/event-form';
import { TicketTypeForm } from '@/components/organizer/ticket-type-form';
import { SubmitEventButton } from '@/components/organizer/submit-event-button';

export const metadata: Metadata = { title: 'Edit event' };

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageRole('ORGANIZER');
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/organizer');
  const { id } = await params;

  const event = await prisma.event.findUnique({
    where: { id },
    include: { ticketTypes: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!event) notFound();
  try {
    requireOwner(user, event.organizerId);
  } catch {
    redirect('/organizer');
  }

  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true },
  });

  const initial: EventFormInput = {
    id: event.id,
    title: event.title,
    slug: event.slug,
    summary: event.summary,
    description: event.description,
    categoryId: event.categoryId,
    posterUrl: event.posterUrl,
    venueName: event.venueName,
    address: event.address,
    city: event.city,
    postalCode: event.postalCode ?? '',
    timezone: event.timezone,
    startAt: toLocalInput(event.startAt),
    endAt: toLocalInput(event.endAt),
    ageRestriction: event.ageRestriction ?? '',
    accessibilityInfo: event.accessibilityInfo ?? '',
    cancellationPolicy: event.cancellationPolicy,
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/organizer/events" className="text-sm font-medium text-muted-foreground hover:underline">
            ← My events
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{event.title}</h1>
            <StatusBadge status={event.status} />
          </div>
          {event.status === 'REJECTED' && event.rejectionReason ? (
            <p className="mt-2 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
              Reason: {event.rejectionReason}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          {['DRAFT', 'REJECTED'].includes(event.status) ? (
            <SubmitEventButton eventId={event.id} />
          ) : null}
          <Button asChild variant="outline">
            <Link href={`/events/${event.slug}`}>Preview</Link>
          </Button>
        </div>
      </div>

      <div className="space-y-8">
        <EventForm categories={categories} initial={initial} />

        <section className="rounded-lg border bg-card p-5">
          <h2 className="text-lg font-semibold">Ticket types</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {event.ticketTypes.length === 0
              ? 'Add at least one ticket type before submitting for review.'
              : 'Manage pricing and inventory for this event.'}
          </p>
          <ul className="mt-4 space-y-2">
            {event.ticketTypes.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                <div>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-xs text-muted-foreground">
                    <CurrencyDisplay amountMinor={t.priceMinor} currency={t.currency} freeLabel="Free" /> ·{' '}
                    {t.soldCount} sold · {t.reservedCount} held · {t.totalInventory} total
                  </p>
                </div>
                <TicketTypeForm
                  eventId={event.id}
                  ticketTypeId={t.id}
                  isActive={t.isActive}
                  timezone={event.timezone}
                />
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold">Add ticket type</h3>
            <TicketTypeForm eventId={event.id} timezone={event.timezone} />
          </div>
        </section>
      </div>
    </div>
  );
}
