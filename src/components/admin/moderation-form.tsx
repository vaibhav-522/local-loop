'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { moderateEventAction } from '@/modules/admin/actions';

export function ModerationForm({ eventId, status }: { eventId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'APPROVE' | 'REJECT' | 'UNPUBLISH' | 'CANCEL') {
    setBusy(decision);
    setError(null);
    const reason = decision === 'APPROVE' ? '' : window.prompt(`Reason for ${decision.toLowerCase()}:`) ?? '';
    if (decision !== 'APPROVE' && reason.trim().length < 5) {
      setError('A reason of at least 5 characters is required.');
      setBusy(null);
      return;
    }
    try {
      const r = await moderateEventAction(eventId, { decision, reason: reason || undefined });
      if (!r.ok) {
        setError(r.error ?? 'Decision failed.');
        return;
      }
      router.refresh();
    } catch {
      setError('Decision failed. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 lg:w-64">
      <div className="flex flex-wrap gap-2">
        {status === 'SUBMITTED' || status === 'REJECTED' ? (
          <Button type="button" size="sm" onClick={() => decide('APPROVE')} disabled={!!busy}>
            {busy === 'APPROVE' ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Approve
          </Button>
        ) : null}
        {status === 'SUBMITTED' || status === 'PUBLISHED' ? (
          <Button type="button" size="sm" variant="outline" onClick={() => decide('REJECT')} disabled={!!busy}>
            Reject
          </Button>
        ) : null}
        {status === 'PUBLISHED' ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => decide('UNPUBLISH')} disabled={!!busy}>
            Unpublish
          </Button>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
