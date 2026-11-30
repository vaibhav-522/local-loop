'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { clientIp } from '@/lib/client-ip';
import { createBooking, BookingError } from '@/modules/bookings/reservation';
import { confirmSimulatedPayment } from '@/modules/bookings/payment';
import { ticketSelectionSchema, simulatedPaymentSchema } from '@/schemas/booking';
import { emailSchema } from '@/schemas/common';
import type { PricingResult } from '@/modules/bookings/pricing';

export interface StartBookingResult {
  ok: boolean;
  error?: string;
  bookingId?: string;
  reference?: string;
  expiresAt?: string;
  pricing?: PricingResult;
}

/** Step 1 — validate selection, create the hold, and return server-computed pricing. */
export async function startBookingAction(input: {
  eventSlug: string;
  selections: { ticketTypeId: string; quantity: number }[];
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  idempotencyKey: string;
}): Promise<StartBookingResult> {
  const user = await getSessionUser();

  // Bucket by account when signed in, by IP otherwise — one shared
  // `guest` bucket let ANY visitor exhaust the limit for everyone else
  // (trivial to trigger deliberately: 8 attempts per minute, globally).
  const bucket = user ? `book:user:${user.id}` : `book:ip:${await clientIp()}`;
  const rl = rateLimit(bucket, 8, 60_000);
  if (!rl.ok) {
    return { ok: false, error: 'Too many booking attempts. Please wait a moment and try again.' };
  }

  const parsed = ticketSelectionSchema.safeParse({
    eventSlug: input.eventSlug,
    selections: input.selections,
    idempotencyKey: input.idempotencyKey,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ticket selection.' };
  }
  if (!input.customerName?.trim() || !input.customerEmail?.trim()) {
    return { ok: false, error: 'Customer name and email are required.' };
  }
  // Server-side validation — the client schema is a UX aid, not a control.
  const email = emailSchema.safeParse(input.customerEmail);
  if (!email.success) {
    return { ok: false, error: email.error.issues[0]?.message ?? 'Enter a valid email address.' };
  }

  try {
    const result = await createBooking({
      ...parsed.data,
      customerName: input.customerName.trim(),
      customerEmail: email.data,
      customerPhone: input.customerPhone?.trim() || undefined,
      user,
    });
    revalidatePath('/events/[slug]', 'page');
    return {
      ok: true,
      bookingId: result.bookingId,
      reference: result.reference,
      expiresAt: result.expiresAt.toISOString(),
      pricing: result.pricing,
    };
  } catch (err) {
    if (err instanceof BookingError) return { ok: false, error: err.message };
    console.error('startBookingAction failed:', err);
    return { ok: false, error: 'Could not reserve tickets. Please try again.' };
  }
}

export interface PayResult {
  ok: boolean;
  error?: string;
  status?: 'CONFIRMED' | 'FAILED' | 'CANCELLED' | 'ALREADY_PROCESSED';
  reference?: string;
  ticketCodes?: string[];
}

/** Step 2 — simulate the payment outcome and issue/cancel tickets atomically. */
export async function confirmPaymentAction(input: {
  bookingId: string;
  outcome: 'SUCCESS' | 'FAILURE' | 'CANCELLATION';
  idempotencyKey: string;
}): Promise<PayResult> {
  const parsed = simulatedPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid payment input.' };
  }

  // Ownership check: a booking may only be paid by its owner (or an admin).
  const user = await getSessionUser();
  const { prisma } = await import('@/lib/prisma');
  const booking = await prisma.booking.findUnique({
    where: { id: parsed.data.bookingId },
    select: { userId: true },
  });
  if (!booking) return { ok: false, error: 'Booking not found.' };
  if (booking.userId && booking.userId !== user?.id && user?.role !== 'ADMIN') {
    return { ok: false, error: 'You are not allowed to pay for this booking.' };
  }
  if (!booking.userId && user) {
    // Guest booking: allow the signed-in user to continue only if email matches.
    const b = await prisma.booking.findUnique({
      where: { id: parsed.data.bookingId },
      select: { customerEmail: true },
    });
    const u = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true } });
    if (b?.customerEmail.toLowerCase() !== u?.email.toLowerCase()) {
      return { ok: false, error: 'You are not allowed to pay for this booking.' };
    }
  }

  try {
    const result = await confirmSimulatedPayment(parsed.data);
    revalidatePath('/my-bookings');
    revalidatePath('/organizer');
    return {
      ok: true,
      status: result.status,
      reference: result.bookingReference,
      ticketCodes: result.ticketCodes,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Payment could not be processed.',
    };
  }
}
