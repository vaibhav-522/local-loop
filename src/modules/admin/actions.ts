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
  APPROVE: ['SUBMITTED', 'REJECTED'],
  REJECT: ['SUBMITTED', 'PUBLISHED'],
  UNPUBLISH: ['PUBLISHED'],
  CANCEL: ['SUBMITTED', 'PUBLISHED', 'UNPUBLISHED', 'REJECTED'],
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
    await prisma.event.update({
      where: { id: eventId },
      data: {
        status: next,
        rejectionReason: decision === 'REJECT' ? reason : null,
        ...(decision === 'APPROVE' ? { publishedAt: new Date() } : {}),
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: `EVENT_${decision}`,
        entityType: 'Event',
        entityId: eventId,
        metadata: { reason: reason ?? null, from: event.status, to: next },
      },
    });

    // Cancelling a live event must not leave customers holding tickets.
    let bookingsCancelled = 0;
    const refundFailures: string[] = [];
    if (decision === 'CANCEL') {
      const confirmed = await prisma.booking.findMany({
        where: { eventId, status: 'CONFIRMED' },
        select: { id: true },
      });
      for (const booking of confirmed) {
        try {
          await cancelBooking({
            bookingId: booking.id,
            reason: `Event cancelled: ${reason ?? 'no reason given'}`,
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
      // The event is cancelled — every remaining checkout hold for it is dead
      // and must be returned to inventory (and those bookings marked EXPIRED).
      await releaseHoldsForEvent(eventId);
    } else if (decision === 'UNPUBLISH') {
      // No longer sellable → outstanding holds are dead too.
      await releaseHoldsForEvent(eventId);
    }

    revalidatePath('/admin');
    revalidatePath('/organizer');
    revalidatePath(`/events/${event.slug}`);
    const failed = refundFailures.length > 0;
    return {
      ok: !failed,
      ...(failed ? { error: 'Some refunds failed. Review the affected bookings manually.' } : {}),
      bookingsCancelled,
      refundFailures,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message ?? 'Moderation failed.' };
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
