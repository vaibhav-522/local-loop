'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toggleTicketTypeAction, createTicketTypeAction } from '@/modules/events/organizer-actions';

export function TicketTypeForm({
  eventId,
  ticketTypeId,
  isActive,
  timezone,
}: {
  eventId: string;
  ticketTypeId?: string;
  isActive?: boolean;
  /** The event's IANA timezone — sales windows are entered in it. */
  timezone?: string;
}) {
  const router = useRouter();
  const isToggle = !!ticketTypeId;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [form, setForm] = useState({
    name: '',
    priceRupees: '0',
    totalInventory: '50',
    minPerOrder: '1',
    maxPerOrder: '10',
    salesStartAt: '',
    salesEndAt: '',
  });

  function set(k: keyof typeof form, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function onToggle() {
    setBusy(true);
    setError(null);
    try {
      const r = await toggleTicketTypeAction(eventId, ticketTypeId!);
      if (!r.ok) setError(r.error ?? 'Could not update ticket type.');
      else router.refresh();
    } catch {
      setError('Could not update ticket type.');
    } finally {
      setBusy(false);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(false);
    try {
      const price = Math.round(Number(form.priceRupees) * 100);
      if (!Number.isFinite(price) || price < 0) throw new Error('Enter a valid price.');
      const r = await createTicketTypeAction(eventId, {
        name: form.name,
        priceMinor: price,
        totalInventory: Number(form.totalInventory),
        minPerOrder: Number(form.minPerOrder),
        maxPerOrder: Number(form.maxPerOrder),
        // Raw datetime-local wall-clock values: the server interprets them in
        // the EVENT's timezone, exactly like the event's own start/end fields.
        // Pre-converting here to a browser-local instant would disagree with
        // the event's times whenever the browser zone differs from the venue.
        salesStartAt: form.salesStartAt,
        salesEndAt: form.salesEndAt,
        isActive: true,
        currency: 'INR',
      });
      if (!r.ok) {
        setError(r.error ?? 'Could not add ticket type.');
        return;
      }
      setSuccess(true);
      setForm({ name: '', priceRupees: '0', totalInventory: '50', minPerOrder: '1', maxPerOrder: '10', salesStartAt: '', salesEndAt: '' });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (isToggle) {
    return (
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onToggle} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {isActive ? 'Deactivate' : 'Activate'}
        </Button>
        {error ? <span role="alert" className="text-xs text-destructive">{error}</span> : null}
      </div>
    );
  }

  return (
    <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive sm:col-span-full">{error}</p>
      ) : null}
      {success ? (
        <p role="status" className="text-xs font-medium text-success sm:col-span-full">Ticket type added.</p>
      ) : null}
      <div className="space-y-1.5">
        <Label>Name</Label>
        <Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="General Admission" required />
      </div>
      <div className="space-y-1.5">
        <Label>Price (₹)</Label>
        <Input type="number" min="0" step="0.01" value={form.priceRupees} onChange={(e) => set('priceRupees', e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label>Inventory</Label>
        <Input type="number" min="1" value={form.totalInventory} onChange={(e) => set('totalInventory', e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label>Min per order</Label>
        <Input type="number" min="1" value={form.minPerOrder} onChange={(e) => set('minPerOrder', e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label>Max per order</Label>
        <Input type="number" min="1" value={form.maxPerOrder} onChange={(e) => set('maxPerOrder', e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`salesStartAt-${eventId}`}>Sales start</Label>
        <Input
          id={`salesStartAt-${eventId}`}
          type="datetime-local"
          value={form.salesStartAt}
          onChange={(e) => set('salesStartAt', e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">Times are in {timezone ?? 'Asia/Kolkata'}.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`salesEndAt-${eventId}`}>Sales end</Label>
        <Input
          id={`salesEndAt-${eventId}`}
          type="datetime-local"
          value={form.salesEndAt}
          onChange={(e) => set('salesEndAt', e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">Must end before the event starts.</p>
      </div>
      <div className="flex items-end">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Add
        </Button>
      </div>
    </form>
  );
}
