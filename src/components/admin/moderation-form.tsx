'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { moderateEventAction, retryEventRefundsAction } from '@/modules/admin/actions';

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
      if (r.refundFailures?.length) {
        // The decision itself succeeded — refunds failing is a follow-up issue.
        setError(`Decision applied, but ${r.refundFailures.length} refund(s) failed. Review the affected bookings manually.`);
        return;
      }
      router.refresh();
    } catch {
      setError('Decision failed. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function retryRefunds() {
    setBusy('RETRY');
    setError(null);
    try {
      const r = await retryEventRefundsAction(eventId);
      if (!r.ok) {
        setError(r.error ?? 'Refund retry failed.');
        return;
      }
      if (r.refundFailures?.length) {
        setError(`Refund retry finished with ${r.refundFailures.length} failure(s). Review the affected bookings manually.`);
        return;
      }
      router.refresh();
    } catch {
      setError('Refund retry failed. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 lg:w-64">
      <div className="flex flex-wrap gap-2">
        {(status === 'SUBMITTED' || status === 'REJECTED' || status === 'UNPUBLISHED') ? (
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
        {status === 'CANCELLED' ? (
          <Button type="button" size="sm" variant="outline" onClick={() => retryRefunds()} disabled={!!busy}>
            {busy === 'RETRY' ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Retry refunds
          </Button>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
