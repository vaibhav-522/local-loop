import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { QrCode, MapPin, CalendarDays } from 'lucide-react';
import { createHash } from 'node:crypto';
import { getSessionUser } from '@/lib/auth';
import { getMyTicket } from '@/modules/bookings/queries';
import { ticketQrDataUrl } from '@/modules/tickets/qr';
import { StatusBadge } from '@/components/events/status-badge';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { EventPoster } from '@/components/events/event-poster';

export const metadata: Metadata = { title: 'Your ticket' };

export default async function TicketPage({
  params,
}: {
  params: Promise<{ ticketCode: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    // Return the visitor to the ticket they were trying to open, not to a
    // generic bookings page.
    const { ticketCode } = await params;
    redirect(`/login?next=${encodeURIComponent(`/tickets/${ticketCode}`)}`);
  }

  const { ticketCode } = await params;
  const ticket = await getMyTicket(user.id, ticketCode);
  if (!ticket) notFound();

  const booking = ticket.bookingItem.booking;
  const event = booking.event;
  const qr = await ticketQrDataUrl(ticket.ticketCode);
  // Cache-bust the poster using a stable hash so no random value leaks into SSR.
  const posterVersion = createHash('sha256').update(event.posterUrl).digest('hex').slice(0, 8);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Your digital ticket</h1>
          <p className="mt-1 font-mono text-sm text-muted-foreground">{ticket.ticketCode}</p>
        </div>
        <StatusBadge status={ticket.status} />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="relative h-40">
          <EventPoster
            src={`${event.posterUrl}?v=${posterVersion}`}
            alt={`${event.title} poster`}
            slug={event.slug}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="p-6">
          <h2 className="text-xl font-semibold">{event.title}</h2>
          <div className="mt-3 space-y-2 text-sm text-muted-foreground">
            <p className="flex items-center gap-2">
              <CalendarDays className="size-4" aria-hidden />
              <DateTimeDisplay startAt={event.startAt} endAt={event.endAt} timezone={event.timezone} mode="full" />
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="size-4" aria-hidden />
              {event.venueName}, {event.address}, {event.city}
            </p>
          </div>

          <div className="mt-8 flex flex-col items-center gap-4 border-t pt-6 sm:flex-row sm:justify-between">
            <div className="text-center sm:text-left">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Attendee</p>
              <p className="mt-0.5 font-medium">{booking.customerName}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Booking ref: <span className="font-mono">{booking.bookingReference}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Ticket type: {ticket.bookingItem.ticketType?.name ?? ticket.bookingItem.ticketNameSnapshot}
              </p>
            </div>
            <div className="flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL QR, not a remote asset */}
              <img
                src={qr}
                alt={`QR code for ticket ${ticket.ticketCode}`}
                className="size-40 rounded-md border bg-white p-2"
              />
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <QrCode className="size-3" aria-hidden /> Show this code at the entrance
              </p>
            </div>
          </div>

          {/* A refunded/cancelled booking must never present as a valid pass —
              even for a legacy row whose ticket status still reads CHECKED_IN. */}
          {booking.status !== 'CONFIRMED' ? (
            <p className="mt-6 rounded-md bg-destructive/10 p-3 text-center text-sm text-destructive">
              The booking for this ticket was {booking.status === 'CANCELLED' ? 'cancelled and refunded' : 'closed'} — this ticket is no longer valid for entry.
            </p>
          ) : null}
          {booking.status === 'CONFIRMED' && ticket.status === 'CHECKED_IN' ? (
            <p className="mt-6 rounded-md bg-success/10 p-3 text-center text-sm text-success">
              This ticket has been checked in at {ticket.checkedInAt?.toLocaleString('en-IN')}.
            </p>
          ) : null}
          {booking.status === 'CONFIRMED' && ticket.status === 'CANCELLED' ? (
            <p className="mt-6 rounded-md bg-destructive/10 p-3 text-center text-sm text-destructive">
              This ticket has been cancelled and is no longer valid.
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-6 flex justify-center">
        <Link href="/my-bookings" className="text-sm font-medium text-brand-600 hover:underline">
          ← Back to my bookings
        </Link>
      </div>
    </div>
  );
}
