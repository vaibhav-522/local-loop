'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import { moderationSchema, categoryFormSchema } from '@/schemas/event';
import { cancelBooking } from '@/modules/bookings/cancel';
import { releaseHoldsForEvent } from '@/modules/bookings/release-expired-holds';
import type { EventStatus, UserRole } from '@/generated/prisma/client';

function assertAdmin() {
  const user = getSessionUser();
  return user.then((u) => {
    requireRole(u, 'ADMIN');
    return u!;
  });
}

export interface AdminResult {
  ok: boolean;
  error?: string;
  /** Optional success note shown to the organizer. */
  message?: string;
  /** Bookings cancelled + refunded as a side effect of an event cancellation. */
  bookingsCancelled?: number;
  /** Bookings whose refund failed during a platform cancellation. */
  refundFailures?: string[];
}

/** Which current statuses each moderation decision may move FROM. */
const MODERATION_TRANSITIONS: Record<string, EventStatus[]> = {
  // UNPUBLISHED is a revisable state: an admin may re-approve an event that
  // was unpublished (e.g. after a live edit went back to review).
  APPROVE: ['SUBMITTED', 'REJECTED', 'UNPUBLISHED'],
  // A live (PUBLISHED) event is rejected by UNPUBLISH + content rejection, or
  // outright CANCEL — REJECT itself is only a decision for content that has
  // been accepted and is awaiting publication.
  REJECT: ['SUBMITTED'],
  UNPUBLISH: ['PUBLISHED'],
  CANCEL: ['SUBMITTED', 'PUBLISHED', 'UNPUBLISHED', 'REJECTED'],
};

/** Past-tense label for a moderation decision, for operator-facing messages. */
const DECISION_PAST: Record<string, string> = {
  APPROVE: 'approved',
  REJECT: 'rejected',
  UNPUBLISH: 'unpublished',
  CANCEL: 'cancelled',
};

/** Approve/reject/unpublish/cancel an event with an audited decision. */
export async function moderateEventAction(
  eventId: string,
  input: { decision: string; reason?: string },
): Promise<AdminResult> {
  try {
    const admin = await assertAdmin();
    const parsed = moderationSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid decision.' };
    }
    const { decision, reason } = parsed.data;

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event) return { ok: false, error: 'Event not found.' };

    // State rules are enforced server-side: the UI hiding a button is not
    // validation (a DRAFT can never be approved, a CANCELLED event never
    // re-published, etc.).
    const allowedFrom = MODERATION_TRANSITIONS[decision] ?? [];
    if (!allowedFrom.includes(event.status)) {
      return {
        ok: false,
        error: `Cannot ${decision.toLowerCase()} an event in "${event.status}" status.`,
      };
    }

    const statusMap: Record<string, EventStatus> = {
      APPROVE: 'PUBLISHED',
      REJECT: 'REJECTED',
      UNPUBLISH: 'UNPUBLISHED',
      CANCEL: 'CANCELLED',
    };
    const next = statusMap[decision];

    const isCancel = decision === 'CANCEL';
    const isReject = decision === 'REJECT';
    const isUnpublish = decision === 'UNPUBLISH';
    const shouldRefund = isCancel || isReject;
    const shouldReleaseHolds = isCancel || isReject || isUnpublish;

    // REJECT is a content decision, not a bulk refund. A live edit puts a
    // previously-published event (with its confirmed bookings intact) into
    // SUBMITTED — rejecting it would wipe every attendee while the organizer
    // could simply resubmit. Send the operator to CANCEL (the explicit,
    // refunding decision) or APPROVE instead.
    if (isReject) {
      const confirmedCount = await prisma.booking.count({
        where: { eventId, status: 'CONFIRMED' },
      });
      if (confirmedCount > 0) {
        return {
          ok: false,
          error: `This event has ${confirmedCount} confirmed booking(s). Rejecting would refund every attendee — use Cancel to refund and stop the event, or Approve to keep it live.`,
        };
      }
    }

    // The decision FIRST, as its own transaction: flipping the event row
    // serializes against any in-flight payment (which takes the Event lock
    // FOR SHARE inside its transaction), so a confirmation either commits
    // before the flip — and is then picked up by the refund sweep below — or
    // observes the new status and fails the PUBLISHED guard. Refunding first
    // would leave a window where a payment confirms after the list is read
    // and is never refunded; it would also leave refunded bookings on a still-
    // live event if this status write failed. The flip is conditional on the
    // status we validated above so a concurrent decision cannot be overwritten.
    const decisionTx = await prisma.$transaction(async (tx) => {
      const flipped = await tx.event.updateMany({
        where: { id: eventId, status: event.status },
        data: {
          status: next,
          rejectionReason: isReject ? reason : null,
          ...(decision === 'APPROVE' ? { publishedAt: new Date() } : {}),
        },
      });
      if (flipped.count === 0) return false;
      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: `EVENT_${decision}`,
          entityType: 'Event',
          entityId: eventId,
          metadata: { reason: reason ?? null, from: event.status, to: next },
        },
      });
      return true;
    });
    if (!decisionTx) {
      return { ok: false, error: 'The event changed state while you were deciding. Refresh and try again.' };
    }

    let bookingsCancelled = 0;
    const refundFailures: string[] = [];
    // The event is already in its terminal state: a stopped event must not
    // leave customers holding tickets with money on the way out — refund
    // every confirmed booking.
    if (shouldRefund) {
      const confirmed = await prisma.booking.findMany({
        where: { eventId, status: 'CONFIRMED' },
        select: { id: true },
      });
      for (const booking of confirmed) {
        try {
          await cancelBooking({
            bookingId: booking.id,
            reason: `Event ${isCancel ? 'cancelled' : 'rejected'}: ${reason ?? 'no reason given'}`,
            actorId: admin.id,
            // Platform-initiated: the event is gone, the cutoff window is moot.
            force: true,
          });
          bookingsCancelled += 1;
        } catch (err) {
          // Refund failures must be surfaced, not silently swallowed.
          console.error('Event cancellation → booking refund failed:', booking.id, err);
          refundFailures.push(booking.id);
        }
      }
    }
    // Cancelled, rejected or unpublished — every remaining checkout hold is dead
    // and must be returned to inventory (and those bookings marked EXPIRED).
    // UNPUBLISH is included: holds on an unpublished event can never convert.
    if (shouldReleaseHolds) {
      await releaseHoldsForEvent(eventId, `Event ${DECISION_PAST[decision] ?? 'stopped'}`);
    }

    revalidatePath('/admin');
    revalidatePath('/organizer');
    revalidatePath(`/events/${event.slug}`);
    // The moderation decision itself succeeded — the event now sits in its
    // terminal decision state. Refund failures are tracked separately and must
    // not make the cancellation read as failed from the operator's side.
    const failedRefunds = refundFailures.length > 0;
    return {
      ok: true,
      ...(failedRefunds
        ? {
            error: `Event ${DECISION_PAST[decision] ?? decision}, but ${refundFailures.length} refund(s) failed. Review the affected bookings manually.`,
          }
        : {}),
      bookingsCancelled,
      refundFailures,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message ?? 'Moderation failed.' };
  }
}

/**
 * Re-run refunds for bookings that were cancelled as part of an event
 * cancellation but whose refund failed back then (the failed cancel rolls back,
 * so the booking is still CONFIRMED and the conditional cancel flip can be
 * retried cleanly).
 */
export async function retryEventRefundsAction(eventId: string): Promise<AdminResult> {
  try {
    const admin = await assertAdmin();
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event) return { ok: false, error: 'Event not found.' };
    if (event.status !== 'CANCELLED') {
      return { ok: false, error: 'Refunds can only be retried for cancelled events.' };
    }

    const confirmed = await prisma.booking.findMany({
      where: { eventId, status: 'CONFIRMED' },
      select: { id: true },
    });
    const refundFailures: string[] = [];
    for (const booking of confirmed) {
      try {
        await cancelBooking({
          bookingId: booking.id,
          reason: 'Event cancelled — refund retry',
          actorId: admin.id,
          // Platform-initiated: the event is gone, the cutoff window is moot.
          force: true,
        });
      } catch (err) {
        console.error('Event cancellation → booking refund failed:', booking.id, err);
        refundFailures.push(booking.id);
      }
    }

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'EVENT_REFUND_RETRY',
        entityType: 'Event',
        entityId: eventId,
        metadata: { reason: 'Refund retry after failed cancellation' },
      },
    });
    revalidatePath('/admin');
    revalidatePath('/organizer');
    revalidatePath(`/events/${event.slug}`);

    const failedRefunds = refundFailures.length > 0;
    // The retry leg itself ran; surface any refunds that failed again instead
    // of reporting unconditional success.
    return {
      ok: true,
      ...(failedRefunds
        ? {
            error: `Refund retry completed with ${refundFailures.length} failure(s). Review the affected bookings manually.`,
          }
        : {}),
      bookingsCancelled: confirmed.length - refundFailures.length,
      refundFailures,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message ?? 'Refund retry failed.' };
  }
}

/** Change a user's role or active flag with a mandatory audit reason. */
export async function updateUserAdminAction(
  userId: string,
  input: { role?: string; isActive?: boolean; reason: string },
): Promise<AdminResult> {
  try {
    const admin = await assertAdmin();
    if (userId === admin.id) return { ok: false, error: 'You cannot modify your own account here.' };
    if (!input.reason || input.reason.trim().length < 3) {
      return { ok: false, error: 'An audit reason (3+ characters) is required.' };
    }
    const role = input.role === 'ADMIN' || input.role === 'ORGANIZER' || input.role === 'CUSTOMER'
      ? (input.role as UserRole)
      : undefined;
    const before = await prisma.user.findUnique({ where: { id: userId } });
    if (!before) return { ok: false, error: 'User not found.' };

    await prisma.user.update({
      where: { id: userId },
      data: { ...(role ? { role } : {}), ...(typeof input.isActive === 'boolean' ? { isActive: input.isActive } : {}) },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'USER_UPDATED',
        entityType: 'User',
        entityId: userId,
        metadata: { reason: input.reason, role: role ?? null, isActive: input.isActive ?? null },
      },
    });
    revalidatePath('/admin/users');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message ?? 'Update failed.' };
  }
}

/** Create or update a category. */
export async function saveCategoryAction(
  input: Record<string, unknown> & { id?: string },
): Promise<AdminResult> {
  try {
    const admin = await assertAdmin();
    const parsed = categoryFormSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid category.' };
    }
    const d = parsed.data;
    if (input.id) {
      await prisma.category.update({
        where: { id: input.id },
        data: { name: d.name, slug: d.slug, description: d.description ?? null, imageUrl: d.imageUrl ?? null, isActive: d.isActive ?? true },
      });
    } else {
      await prisma.category.create({
        data: { name: d.name, slug: d.slug, description: d.description ?? null, imageUrl: d.imageUrl ?? null, isActive: d.isActive ?? true },
      });
    }
    await prisma.auditLog.create({
      data: { actorId: admin.id, action: input.id ? 'CATEGORY_UPDATED' : 'CATEGORY_CREATED', entityType: 'Category', entityId: input.id ?? d.slug, metadata: { slug: d.slug } },
    });
    revalidatePath('/admin/categories');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message ?? 'Could not save category.' };
  }
}

/** Allowlist of settings an admin may write, with their value rules. */
function intRule(min: number, max: number, label: string) {
  return (value: unknown): string | null =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
      ? null
      : `${label} must be a whole number between ${min} and ${max}.`;
}

const SETTING_RULES: Record<string, (value: unknown) => string | null> = {
  brandName: (v) =>
    typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 60
      ? null
      : 'Brand name must be 1–60 characters.',
  supportEmail: (v) =>
    typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) && v.trim().length <= 254
      ? null
      : 'Support email must be a valid email address.',
  defaultCurrency: (v) =>
    typeof v === 'string' && /^[A-Z]{3}$/.test(v)
      ? null
      : 'Currency must be a 3-letter ISO 4217 code (e.g. INR).',
  bookingFeePerTicketMinor: intRule(0, 1_000_000, 'Per-ticket fee (paise)'),
  bookingFeePercent: intRule(0, 100, 'Booking fee percent'),
  taxPercent: intRule(0, 100, 'Tax percent'),
  cancellationCutoffHours: intRule(0, 720, 'Cancellation cutoff (hours)'),
  checkoutHoldMinutes: intRule(1, 1440, 'Checkout hold (minutes)'),
};

/** Update a platform setting value (JSON) with an audit trail. */
export async function updateSettingAction(key: string, value: unknown): Promise<AdminResult> {
  try {
    const admin = await assertAdmin();

    // Allowlist first: arbitrary keys would otherwise let an admin (or anyone
    // who reaches the action) seed rows that settings.ts never sanitizes.
    const rule = SETTING_RULES[key];
    if (!rule) return { ok: false, error: `Unknown setting "${key}".` };
    const problem = rule(value);
    if (problem) return { ok: false, error: problem };

    // Normalize to a JSON-primitive value (Prisma Json input disallows `unknown`).
    const jsonValue: string | number =
      typeof value === 'number' && Number.isFinite(value) ? value : String(value ?? '').trim();

    await prisma.platformSetting.upsert({
      where: { key },
      update: { value: jsonValue },
      create: { key, value: jsonValue },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'SETTING_UPDATED',
        entityType: 'PlatformSetting',
        entityId: key,
        metadata: { value: jsonValue },
      },
    });
    revalidatePath('/admin/settings');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message ?? 'Could not update setting.' };
  }
}
