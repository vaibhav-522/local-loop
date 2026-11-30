'use server';

import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import { checkInTicket } from '@/modules/tickets/check-in';
import { checkInSchema } from '@/schemas/booking';
import type { CheckInResult } from '@/modules/tickets/check-in';

export interface CheckInActionResult {
  ok: boolean;
  error?: string;
  result?: CheckInResult;
}

export async function checkInAction(input: {
  eventSlug: string;
  ticketCode: string;
}): Promise<CheckInActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'You must be signed in.' };

  const parsed = checkInSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ticket code.' };
  }

  // Ownership is re-checked inside checkInTicket via requireOwner.
  try {
    const result = await checkInTicket({ ...parsed.data, actor: user });
    return { ok: true, result };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Check-in failed.';
    return { ok: false, error: message };
  }
}

/** Organizer's bookings across their events. */
export async function listOrganizerBookings() {
  const user = await getSessionUser();
  if (!user) return [];
  try {
    // Role check, not ownership: requireOwner(user, '') rejected every
    // organizer, which made this list (and the page) permanently empty.
    requireRole(user, 'ORGANIZER');
  } catch {
    return [];
  }
  return prisma.booking.findMany({
    where: { event: { organizerId: user.id } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      event: { select: { title: true, slug: true } },
      items: { select: { ticketNameSnapshot: true, quantity: true } },
    },
  });
}
