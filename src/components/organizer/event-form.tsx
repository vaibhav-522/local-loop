'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  createEventAction,
  updateEventAction,
  type ActionResult,
} from '@/modules/events/organizer-actions';

export interface EventFormInput {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  categoryId: string;
  posterUrl: string;
  venueName: string;
  address: string;
  city: string;
  postalCode: string;
  timezone: string;
  startAt: string;
  endAt: string;
  ageRestriction: string;
  accessibilityInfo: string;
  cancellationPolicy: string;
}

function toLocalInput(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = new Date(date);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
}

/** Common IANA zones offered in the form; the stored value is always included. */
const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
];

export function EventForm({
  categories,
  initial,
}: {
  categories: { id: string; name: string }[];
  initial?: EventFormInput;
}) {
  const router = useRouter();
  const isEdit = !!initial?.id;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<EventFormInput>(
    initial ?? {
      title: '',
      slug: '',
      summary: '',
      description: '',
      categoryId: categories[0]?.id ?? '',
      posterUrl: '',
      venueName: '',
      address: '',
      city: '',
      postalCode: '',
      timezone: 'Asia/Kolkata',
      startAt: '',
      endAt: '',
      ageRestriction: '',
      accessibilityInfo: '',
      cancellationPolicy: 'Tickets are non-refundable within 24 hours of the event.',
    },
  );

  function set<K extends keyof EventFormInput>(key: K, value: EventFormInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const input: Record<string, unknown> = {
        ...form,
        slug: form.slug.trim() || undefined,
        galleryImages: [],
      };
      const result: ActionResult = isEdit
        ? await updateEventAction(initial!.id!, input)
        : await createEventAction(input);
      if (!result.ok) {
        setError(result.error ?? 'Could not save the event.');
        return;
      }
      setNotice(result.message ?? null);
      if (result.slug) router.push(`/organizer/events/${result.id}`);
      else {
        router.refresh();
        setError(null);
      }
    } catch {
      setError('Could not save the event. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {notice ? (
        <div className="rounded-md border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Basics</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" required className="sm:col-span-2">
            <Input value={form.title} onChange={(e) => set('title', e.target.value)} required />
          </Field>
          <Field label="Slug (optional)">
            <Input
              value={form.slug}
              onChange={(e) => set('slug', e.target.value)}
              placeholder="auto-generated from title"
              disabled={isEdit}
            />
          </Field>
          <Field label="Category" required>
            <select
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={form.categoryId}
              onChange={(e) => set('categoryId', e.target.value)}
              required
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Summary" required className="sm:col-span-2">
            <Textarea rows={2} value={form.summary} onChange={(e) => set('summary', e.target.value)} required />
          </Field>
          <Field label="Description" required className="sm:col-span-2">
            <Textarea rows={6} value={form.description} onChange={(e) => set('description', e.target.value)} required />
          </Field>
          <Field label="Poster URL" className="sm:col-span-2">
            <Input value={form.posterUrl} onChange={(e) => set('posterUrl', e.target.value)} placeholder="/images/events/my-event.svg" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Date & venue</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts at" required>
            <Input type="datetime-local" value={form.startAt} onChange={(e) => set('startAt', e.target.value)} required />
          </Field>
          <Field label="Ends at" required>
            <Input type="datetime-local" value={form.endAt} onChange={(e) => set('endAt', e.target.value)} required />
          </Field>
          <Field label="Venue" required>
            <Input value={form.venueName} onChange={(e) => set('venueName', e.target.value)} required />
          </Field>
          <Field label="City" required>
            <Input value={form.city} onChange={(e) => set('city', e.target.value)} required />
          </Field>
          <Field label="Address" required className="sm:col-span-2">
            <Input value={form.address} onChange={(e) => set('address', e.target.value)} required />
          </Field>
          <Field label="Postal code">
            <Input value={form.postalCode} onChange={(e) => set('postalCode', e.target.value)} />
          </Field>
          <Field
            label="Timezone"
            hint="Start/end are entered as wall-clock time in this timezone."
          >
            <select
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={form.timezone}
              onChange={(e) => set('timezone', e.target.value)}
              required
            >
              {[...new Set([...COMMON_TIMEZONES, form.timezone])]
                .filter(Boolean)
                .map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
            </select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Policies & access</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Age restriction">
            <Input value={form.ageRestriction} onChange={(e) => set('ageRestriction', e.target.value)} placeholder="e.g. 18+" />
          </Field>
          <Field label="Accessibility info">
            <Input value={form.accessibilityInfo} onChange={(e) => set('accessibilityInfo', e.target.value)} />
          </Field>
          <Field label="Cancellation policy" required className="sm:col-span-2">
            <Textarea rows={3} value={form.cancellationPolicy} onChange={(e) => set('cancellationPolicy', e.target.value)} required />
          </Field>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {isEdit ? 'Save changes' : 'Create draft event'}
        </Button>
        <Button asChild type="button" variant="ghost">
          <Link href="/organizer/events">Cancel</Link>
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  required,
  hint,
  className = '',
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <Label>{label}{required ? <span aria-hidden className="ml-0.5 text-destructive">*</span> : null}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export { toLocalInput };
