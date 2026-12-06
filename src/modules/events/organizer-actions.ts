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
  const tz = d.timezone || 'Asia/Kolkata';
  // The form value is wall-clock time in the EVENT's timezone — parse it as
  // such (never in the server's local zone) before comparing against now.
  const startUtc = zonedDateTimeToUtc(d.startAt, tz);
  const endUtc = zonedDateTimeToUtc(d.endAt, tz);
  if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
    return { ok: false, error: 'Invalid start or end date.' };
  }
  // New events must start in the future; edits of live events may correct a
  // past timestamp (e.g. a typo in the date that already passed).
  if (startUtc.getTime() <= Date.now()) {
    return { ok: false, error: 'Start time must be in the future.' };
  }
  if (endUtc.getTime() <= startUtc.getTime()) {
    return { ok: false, error: 'End time must be after start time.' };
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
        timezone: tz,
        startAt: startUtc,
        endAt: endUtc,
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
  const tz = d.timezone || 'Asia/Kolkata';
  const startUtc = zonedDateTimeToUtc(d.startAt, tz);
  const endUtc = zonedDateTimeToUtc(d.endAt, tz);
  if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
    return { ok: false, error: 'Invalid start or end date.' };
  }
  if (endUtc.getTime() <= startUtc.getTime()) {
    return { ok: false, error: 'End time must be after start time.' };
  }
  // Only a live (PUBLISHED) edit may keep a past start time — anything else is
  // headed for (re-)submission, and an event that already started must not be
  // put back into review.
  const isLiveEdit = owner.event.status === 'PUBLISHED';
  if (!isLiveEdit && startUtc.getTime() <= Date.now()) {
    return { ok: false, error: 'Start time must be in the future.' };
  }
  try {
    // The content update is ONE transaction; the live→review status flip is a
    // SEPARATE conditional write: an edit must never carry a stale status back
    // over an admin decision (approve/cancel) that landed after the page load.
    let liveFlipApplied = false;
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
          timezone: tz,
          startAt: startUtc,
          endAt: endUtc,
          ageRestriction: d.ageRestriction ?? null,
          accessibilityInfo: d.accessibilityInfo ?? null,
          cancellationPolicy: d.cancellationPolicy,
        },
      });
      if (isLiveEdit) {
        const flipped = await tx.event.updateMany({
          where: { id: eventId, status: 'PUBLISHED' },
          data: { status: 'SUBMITTED', publishedAt: null },
        });
        liveFlipApplied = flipped.count > 0;
      }
    });

    let message: string | undefined;
    if (isLiveEdit && liveFlipApplied) {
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
      await releaseHoldsForEvent(eventId, 'Live event edited');
      message = 'Saved. Because this event is live, your changes were sent back to admin review.';
      revalidatePath('/admin');
      revalidatePath(`/events/${owner.event.slug}`);
    } else if (isLiveEdit) {
      // The event changed state (e.g. an admin cancelled it) while the form
      // was open: the content was saved, but the status was left alone.
      message =
        'Saved. The event changed status while you were editing, so it was not returned to review — refresh to see its current state.';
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
    // Sales windows are wall-clock values in the EVENT's timezone (same rule
    // as the event's own start/end) — convert both sides to instants first so
    // the comparisons can't mix server-local and true-UTC dates.
    const tz = eventForWindow?.timezone || 'Asia/Kolkata';
    const salesStartUtc = zonedDateTimeToUtc(d.salesStartAt, tz);
    const salesEndUtc = zonedDateTimeToUtc(d.salesEndAt, tz);
    if (Number.isNaN(salesStartUtc.getTime()) || Number.isNaN(salesEndUtc.getTime())) {
      return { ok: false, error: 'Invalid sales window dates.' };
    }
    if (salesEndUtc.getTime() <= salesStartUtc.getTime()) {
      return { ok: false, error: 'Sales end must be after sales start.' };
    }
    if (eventForWindow && salesEndUtc.getTime() > eventForWindow.startAt.getTime()) {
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
        salesStartAt: salesStartUtc,
        salesEndAt: salesEndUtc,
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
