'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import { moderationSchema, categoryFormSchema } from '@/schemas/event';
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
}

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
    revalidatePath('/admin');
    revalidatePath('/organizer');
    revalidatePath(`/events/${event.slug}`);
    return { ok: true };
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

/** Update a platform setting value (JSON) with an audit trail. */
export async function updateSettingAction(key: string, value: unknown): Promise<AdminResult> {
  try {
    const admin = await assertAdmin();
    // Normalize to a JSON-primitive value (Prisma Json input disallows `unknown`).
    const jsonValue: string | number | boolean =
      typeof value === 'number' && Number.isFinite(value)
        ? value
        : typeof value === 'boolean'
          ? value
          : String(value ?? '');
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
