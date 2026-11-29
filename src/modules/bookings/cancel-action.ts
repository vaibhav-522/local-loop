'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { cancelBooking } from '@/modules/bookings/cancel';
import { cancellationSchema } from '@/schemas/booking';

export interface CancelResult {
  ok: boolean;
  error?: string;
  refundedMinor?: number;
  ticketsCancelled?: number;
}

export async function cancelBookingAction(input: {
  bookingId: string;
  bookingReference: string;
  reason: string;
}): Promise<CancelResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'You must be signed in.' };

  const rl = rateLimit(`cancel:${user.id}`, 10, 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many attempts. Please wait a moment.' };

  const parsed = cancellationSchema.safeParse({
    bookingReference: input.bookingReference,
    reason: input.reason,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid cancellation.' };
  }

  try {
    const result = await cancelBooking({
      bookingId: input.bookingId,
      reason: parsed.data.reason,
      actorId: user.id,
    });
    revalidatePath('/my-bookings');
    revalidatePath('/events/[slug]', 'page');
    return {
      ok: true,
      refundedMinor: result.refundedMinor,
      ticketsCancelled: result.ticketsCancelled,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Cancellation failed.',
    };
  }
}
