'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { cancelBookingAction } from '@/modules/bookings/cancel-action';
import { cancellationSchema } from '@/schemas/booking';

type CancelValues = { reason: string };
const cancelFormSchema = cancellationSchema.omit({ bookingReference: true });

export function CancelBookingButton({
  bookingId,
  bookingReference,
}: {
  bookingId: string;
  bookingReference: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CancelValues>({
    resolver: zodResolver(cancelFormSchema),
    defaultValues: { reason: '' },
  });

  async function onSubmit(values: CancelValues) {
    setBusy(true);
    setError(null);
    try {
      const result = await cancelBookingAction({
        bookingId,
        bookingReference,
        reason: values.reason,
      });
      if (!result.ok) {
        setError(result.error ?? 'Cancellation failed.');
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError('Cancellation failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
        Cancel booking
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded-lg border bg-card p-4">
      <Label htmlFor="cancel-reason">Reason for cancellation</Label>
      <Textarea
        id="cancel-reason"
        rows={3}
        aria-invalid={!!errors.reason}
        {...register('reason')}
      />
      {errors.reason ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errors.reason.message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Confirm
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Keep booking
        </Button>
      </div>
    </form>
  );
}
