'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { submitEventAction } from '@/modules/events/organizer-actions';

export function SubmitEventButton({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      const r = await submitEventAction(eventId);
      if (!r.ok) {
        setError(r.error ?? 'Could not submit.');
        return;
      }
      router.refresh();
    } catch {
      setError('Could not submit the event.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end">
      <Button size="sm" onClick={onClick} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        Submit for review
      </Button>
      {error ? <span role="alert" className="mt-1 text-xs text-destructive">{error}</span> : null}
    </div>
  );
}
