'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { checkInAction } from '@/modules/tickets/check-in-action';

export function CheckInForm({ events }: { events: { slug: string; title: string }[] }) {
  const router = useRouter();
  const [eventSlug, setEventSlug] = useState(events[0]?.slug ?? '');
  const [ticketCode, setTicketCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'warning' | 'error'; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await checkInAction({ eventSlug, ticketCode });
      if (!r.ok) {
        setMessage({ tone: 'error', text: r.error ?? 'Check-in failed.' });
        return;
      }
      const result = r.result!;
      if (result.status === 'CHECKED_IN') {
        setMessage({
          tone: 'success',
          text: `Checked in ${result.attendeeName ?? 'attendee'} at ${result.checkedInAt?.toLocaleTimeString('en-IN') ?? 'now'}.`,
        });
        setTicketCode('');
      } else if (result.status === 'ALREADY_CHECKED_IN') {
        setMessage({
          tone: 'warning',
          text: `Already checked in at ${result.checkedInAt?.toLocaleTimeString('en-IN') ?? 'an earlier time'}.`,
        });
      } else {
        setMessage({ tone: 'error', text: 'This ticket was cancelled and cannot be checked in.' });
      }
      router.refresh();
    } catch {
      setMessage({ tone: 'error', text: 'Check-in failed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-lg border bg-card p-5">
      <div className="space-y-1.5">
        <Label htmlFor="event">Event</Label>
        <select
          id="event"
          className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
          value={eventSlug}
          onChange={(e) => setEventSlug(e.target.value)}
          required
        >
          {events.map((e) => <option key={e.slug} value={e.slug}>{e.title}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ticketCode">Ticket code</Label>
        <Input
          id="ticketCode"
          value={ticketCode}
          onChange={(e) => setTicketCode(e.target.value.toUpperCase())}
          placeholder="LL-XXXXXXXXXXXXXX"
          autoComplete="off"
          className="font-mono"
          required
        />
        <p className="text-xs text-muted-foreground">
          Type or scan the code printed on the attendee&apos;s digital ticket.
        </p>
      </div>
      {message ? (
        <div
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-md px-3 py-2 text-sm ${
            message.tone === 'success'
              ? 'bg-success/10 text-success'
              : message.tone === 'warning'
                ? 'bg-warning/15 text-warning-foreground'
                : 'bg-destructive/10 text-destructive'
          }`}
        >
          {message.text}
        </div>
      ) : null}
      <Button type="submit" disabled={busy || !eventSlug || !ticketCode}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ScanLine aria-hidden />}
        Check in
      </Button>
    </form>
  );
}
