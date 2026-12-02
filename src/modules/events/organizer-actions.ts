'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { requireOwner, requireRole } from '@/lib/permissions';
import { eventFormSchema, ticketTypeFormSchema } from '@/schemas/event';
import { recomputeEventMinPrice } from '@/modules/events/min-price';
import { releaseHoldsForEvent } from '@/modules/bookings/release-expired-holds';
import { zonedDateTimeToUtc } from '@/lib/dates';

export interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  slug?: string;
  /** Optional success note shown to the organizer. */
  message?: string;
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

async function ownedEvent(eventId: string) {
  const user = await getSessionUser();
  // Role gate only — requireOwner() with an empty ownerId would compare the
  // caller's id against '' and reject every organizer.
  requireRole(user, 'ORGANIZER');
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new Error('Event not found.');
  requireOwner(user, event.organizerId);
  return { event, user: user! };
}

/** Create a DRAFT event owned by the current organizer. */
export async function createEventAction(input: Record<string, unknown>): Promise<ActionResult> {
  const user = await getSessionUser();
  // Role-only check, returned (never thrown) so the client gets a clean error.
  try {
    requireRole(user, 'ORGANIZER');
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }

  const parsed = eventFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid event details.' };
  }
  const d = parsed.data;
  // New events must start in the future; edits of live events may correct a
  // past timestamp (e.g. a typo in the date that already passed).
  if (new Date(d.startAt).getTime() <= Date.now()) {
    return { ok: false, error: 'Start time must be in the future.' };
  }
  let slug = d.slug?.trim() || slugify(d.title);
  if (!slug) return { ok: false, error: 'Could not derive a valid slug.' };

  // Ensure slug uniqueness.
  const taken = await prisma.event.findUnique({ where: { slug } });
  if (taken) slug = `${slug}-${Date.now().toString(36).slice(-5)}`;

  try {
    const event = await prisma.event.create({
      data: {
        organizerId: user!.id,
        categoryId: d.categoryId,
        title: d.title,
        slug,
        summary: d.summary,
        description: d.description,
        posterUrl: d.posterUrl?.trim() || '/images/placeholders/default.svg',
        venueName: d.venueName,
        address: d.address,
        city: d.city,
        postalCode: d.postalCode ?? null,
        latitude: d.latitude ?? null,
        longitude: d.longitude ?? null,
        timezone: d.timezone || 'Asia/Kolkata',
        startAt: zonedDateTimeToUtc(d.startAt, d.timezone || 'Asia/Kolkata'),
        endAt: zonedDateTimeToUtc(d.endAt, d.timezone || 'Asia/Kolkata'),
        ageRestriction: d.ageRestriction ?? null,
        accessibilityInfo: d.accessibilityInfo ?? null,
        cancellationPolicy: d.cancellationPolicy,
        status: 'DRAFT',
        images: {
          create: (d.galleryImages ?? []).map((g, i) => ({
            imageUrl: g.imageUrl,
            altText: g.altText ?? null,
            sortOrder: i,
          })),
        },
      },
    });
    revalidatePath('/organizer');
    return { ok: true, id: event.id, slug: event.slug };
  } catch (err) {
    console.error('createEventAction:', err);
    return { ok: false, error: 'Could not create the event.' };
  }
}

/** Update an owned event (any status — edits during review are allowed). */
export async function updateEventAction(
  eventId: string,
  input: Record<string, unknown>,
): Promise<ActionResult> {
  let owner: Awaited<ReturnType<typeof ownedEvent>>;
  try {
    owner = await ownedEvent(eventId);
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }

  const parsed = eventFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid event details.' };
  }
  const d = parsed.data;
  try {
    // The content update and the live→review status flip are ONE transaction:
    // an edited PUBLISHED event can never be observed half-written.
    const isLiveEdit = owner.event.status === 'PUBLISHED';
    await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: eventId },
        data: {
          categoryId: d.categoryId,
          title: d.title,
          summary: d.summary,
          description: d.description,
          posterUrl: d.posterUrl?.trim() || '/images/placeholders/default.svg',
          venueName: d.venueName,
          address: d.address,
          city: d.city,
          postalCode: d.postalCode ?? null,
          latitude: d.latitude ?? null,
          longitude: d.longitude ?? null,
          timezone: d.timezone || 'Asia/Kolkata',
          startAt: zonedDateTimeToUtc(d.startAt, d.timezone || 'Asia/Kolkata'),
          endAt: zonedDateTimeToUtc(d.endAt, d.timezone || 'Asia/Kolkata'),
          ageRestriction: d.ageRestriction ?? null,
          accessibilityInfo: d.accessibilityInfo ?? null,
          cancellationPolicy: d.cancellationPolicy,
          status: isLiveEdit ? 'SUBMITTED' : owner.event.status,
          publishedAt: isLiveEdit ? null : owner.event.publishedAt,
        },
      });
    });

    let message: string | undefined;
    if (isLiveEdit) {
      await prisma.auditLog.create({
        data: {
          actorId: owner.user.id,
          action: 'EVENT_SUBMITTED',
          entityType: 'Event',
          entityId: eventId,
          metadata: { reason: 'Live event edited — returned to review' },
        },
      });
      // The event is no longer sellable while it waits for re-review — any
      // outstanding checkout holds are dead and must be returned to stock.
      await releaseHoldsForEvent(eventId);
      message = 'Saved. Because this event is live, your changes were sent back to admin review.';
      revalidatePath('/admin');
      revalidatePath(`/events/${owner.event.slug}`);
    }

    revalidatePath(`/organizer/events/${eventId}`);
    revalidatePath('/organizer');
    return { ok: true, id: eventId, message };
  } catch (err) {
    console.error('updateEventAction:', err);
    return { ok: false, error: 'Could not update the event.' };
  }
}

/** Submit an owned DRAFT/REJECTED event for admin review. */
export async function submitEventAction(eventId: string): Promise<ActionResult> {
  try {
    const { event } = await ownedEvent(eventId);
    if (!['DRAFT', 'REJECTED'].includes(event.status)) {
      return { ok: false, error: 'Only draft or rejected events can be submitted.' };
    }
    const count = await prisma.ticketType.count({ where: { eventId } });
    if (count === 0) {
      return { ok: false, error: 'Add at least one ticket type before submitting.' };
    }
    await prisma.event.update({
      where: { id: eventId },
      data: { status: 'SUBMITTED', rejectionReason: null },
    });
    await prisma.auditLog.create({
      data: {
        actorId: (await getSessionUser())!.id,
        action: 'EVENT_SUBMITTED',
        entityType: 'Event',
        entityId: eventId,
      },
    });
    revalidatePath('/organizer');
    revalidatePath('/admin');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

/** Add a ticket type to an owned event. */
export async function createTicketTypeAction(
  eventId: string,
  input: Record<string, unknown>,
): Promise<ActionResult> {
  try {
    const { event } = await ownedEvent(eventId);
    // Ticket types only enter the pipeline while the event is still a draft;
    // additions to submitted/published events must go through review.
    if (event.status !== 'DRAFT') {
      return { ok: false, error: 'Add ticket types only while the event is a draft.' };
    }
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
  const parsed = ticketTypeFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ticket type.' };
  }
  const d = parsed.data;
  try {
    if (d.minPerOrder > d.totalInventory) {
      return { ok: false, error: 'Minimum per order cannot exceed total inventory.' };
    }
    const eventForWindow = await prisma.event.findUnique({ where: { id: eventId } });
    if (eventForWindow && new Date(d.salesEndAt).getTime() > eventForWindow.startAt.getTime()) {
      return { ok: false, error: 'Sales must end before the event starts.' };
    }
    const tt = await prisma.ticketType.create({
      data: {
        eventId,
        name: d.name,
        description: d.description ?? null,
        priceMinor: d.priceMinor,
        currency: d.currency || 'INR',
        totalInventory: d.totalInventory,
        minPerOrder: d.minPerOrder ?? 1,
        maxPerOrder: d.maxPerOrder ?? 10,
        salesStartAt: zonedDateTimeToUtc(d.salesStartAt, eventForWindow?.timezone || 'Asia/Kolkata'),
        salesEndAt: zonedDateTimeToUtc(d.salesEndAt, eventForWindow?.timezone || 'Asia/Kolkata'),
        isActive: d.isActive ?? true,
      },
    });
    await recomputeEventMinPrice(eventId);
    revalidatePath(`/organizer/events/${eventId}`);
    return { ok: true, id: tt.id };
  } catch (err) {
    console.error('createTicketTypeAction:', err);
    return { ok: false, error: 'Could not add the ticket type.' };
  }
}

/** Toggle a ticket type's active flag (owned event only). */
export async function toggleTicketTypeAction(
  eventId: string,
  ticketTypeId: string,
): Promise<ActionResult> {
  try {
    await ownedEvent(eventId);
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
  const tt = await prisma.ticketType.findFirst({ where: { id: ticketTypeId, eventId } });
  if (!tt) return { ok: false, error: 'Ticket type not found.' };
  await prisma.ticketType.update({
    where: { id: ticketTypeId },
    data: { isActive: !tt.isActive },
  });
  await recomputeEventMinPrice(eventId);
  revalidatePath(`/organizer/events/${eventId}`);
  return { ok: true };
}
