import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Server actions reach for Next's request cache and session helpers — neither
// exists in a plain Node test, so they are replaced by a controllable session.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ getSessionUser: vi.fn() }));

import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createEventAction, updateEventAction } from '@/modules/events/organizer-actions';
import { listOrganizerBookings } from '@/modules/tickets/check-in-action';
import type { SessionUser } from '@/lib/permissions';
import {
  cleanupIntegrationRows,
  makeCategory,
  makeConfirmedBooking,
  makeEvent,
  makeTicketType,
  makeUser,
} from './helpers';

const mockedGetSessionUser = vi.mocked(getSessionUser);

function asSession(user: { id: string; role: SessionUser['role']; name?: string | null }) {
  mockedGetSessionUser.mockResolvedValue({ id: user.id, role: user.role, name: user.name ?? null });
}

function validEventInput(categoryId: string) {
  const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  return {
    title: 'Integration Event Title',
    summary: 'A short summary for the integration event.',
    description:
      'A description that is comfortably longer than the fifty character minimum required by the form schema.',
    categoryId,
    posterUrl: '',
    galleryImages: [] as { imageUrl: string }[],
    venueName: 'Test Venue',
    address: '12 Test Street',
    city: 'Pune',
    timezone: 'Asia/Kolkata',
    startAt: start.toISOString(),
    endAt: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
    cancellationPolicy: 'Standard cancellation policy text used by integration tests.',
  };
}

/**
 * Regression suite for "organizers can't create or edit events": role-only
 * checks must use requireRole(user, 'ORGANIZER'); requireOwner(user, '')
 * compared the caller's id against an empty string and threw for everyone.
 */
describe('organizer actions authorization', () => {
  beforeAll(cleanupIntegrationRows);
  afterAll(cleanupIntegrationRows);

  it('lets an ORGANIZER create a draft event', async () => {
    const organizer = await makeUser('ORGANIZER');
    const category = await makeCategory();
    asSession(organizer);

    const result = await createEventAction(validEventInput(category.id));

    expect(result.ok).toBe(true);
    expect(result.id).toBeTruthy();

    const created = await prisma.event.findUniqueOrThrow({ where: { id: result.id! } });
    expect(created.organizerId).toBe(organizer.id);
    expect(created.status).toBe('DRAFT');
  });

  it('refuses a CUSTOMER without throwing out of the action', async () => {
    const customer = await makeUser('CUSTOMER');
    const category = await makeCategory();
    asSession(customer);

    const result = await createEventAction(validEventInput(category.id));

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/permission/i);
  });

  it('still blocks an organizer from editing someone else’s event', async () => {
    const victim = await makeUser('ORGANIZER');
    const intruder = await makeUser('ORGANIZER');
    const event = await makeEvent({ organizerId: victim.id, status: 'DRAFT' });
    const category = await makeCategory();
    asSession(intruder);

    const result = await updateEventAction(event.id, validEventInput(category.id));

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/you own|permission/i);

    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(after.title).toBe(event.title);
  });

  it('returns a live event to review when its organizer edits it', async () => {
    const organizer = await makeUser('ORGANIZER');
    const event = await makeEvent({ organizerId: organizer.id, status: 'PUBLISHED' });
    const category = await makeCategory();
    asSession(organizer);

    const result = await updateEventAction(event.id, validEventInput(category.id));

    expect(result.ok).toBe(true);
    expect(result.message).toMatch(/review/i);

    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(after.status).toBe('SUBMITTED');
  });

  it('lists the organizer’s bookings instead of an empty array', async () => {
    const organizer = await makeUser('ORGANIZER');
    const customer = await makeUser('CUSTOMER');
    const event = await makeEvent({ organizerId: organizer.id });
    const ticketType = await makeTicketType(event.id);
    await makeConfirmedBooking({
      eventId: event.id,
      ticketTypeId: ticketType.id,
      quantity: 1,
      userId: customer.id,
    });

    asSession(organizer);
    const rows = await listOrganizerBookings();
    expect(rows.some((row) => row.event.slug === event.slug)).toBe(true);

    asSession(customer);
    expect(await listOrganizerBookings()).toEqual([]);
  });
});
