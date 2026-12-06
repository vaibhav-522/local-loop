import { z } from 'zod';
import { minorSchema, slugSchema } from './common';
import { isValidTimeZone } from '@/lib/dates';

/** Event + ticket type validation used by organizer forms and server actions. */

export const EVENT_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'PUBLISHED',
  'REJECTED',
  'CANCELLED',
  'UNPUBLISHED',
] as const;

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .or(z.literal('').transform(() => undefined));

/**
 * Poster/gallery/category images must be a site-relative `/images/…` asset or
 * an absolute `https://` URL. Blocks `javascript:`, `data:`, protocol-relative
 * and plain-http values, so a hostile organizer can't smuggle a URI into an
 * <img src> or an anchor.
 */
function isSafeImageUrl(value: string): boolean {
  if (value.startsWith('/images/')) return true;
  if (value.startsWith('https://') && value.length > 'https://'.length) return true;
  return false;
}

const imageValue = z
  .string()
  .trim()
  .max(500, 'Image URL is too long.')
  .refine((v) => v === '' || isSafeImageUrl(v), {
    message: 'Must be an /images/… path or an https:// URL.',
  });

const posterImageRef = imageValue.optional();
const galleryImageRef = imageValue.min(1, 'Add an image path or remove it.');
const categoryImageRef = imageValue.optional();

export const eventFormSchema = z
  .object({
    title: z.string().trim().min(4, 'Title must be at least 4 characters.').max(160),
    slug: slugSchema.optional(),
    summary: z.string().trim().min(10, 'Write a short summary.').max(300),
    description: z.string().trim().min(50, 'Description must be at least 50 characters.').max(8000),
    categoryId: z.string().min(1, 'Pick a category.'),
    posterUrl: posterImageRef,
    galleryImages: z
      .array(z.object({ imageUrl: galleryImageRef, altText: z.string().max(200).optional() }))
      .max(8)
      .default([]),
    venueName: z.string().trim().min(2, 'Venue name is required.').max(160),
    address: z.string().trim().min(5, 'Address is required.').max(400),
    city: z.string().trim().min(2, 'City is required.').max(80),
    postalCode: optionalTrimmed(12),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    // Free text would let a bogus value crash Intl (RangeError) deep inside
    // date conversion — validate it as an IANA zone up front.
    timezone: z
      .string()
      .min(1)
      .refine(isValidTimeZone, {
        message: 'Enter a valid IANA timezone (e.g. Asia/Kolkata).',
      })
      .default('Asia/Kolkata'),
    startAt: z.string().min(1, 'Start date is required.'),
    endAt: z.string().min(1, 'End date is required.'),
    ageRestriction: optionalTrimmed(60),
    accessibilityInfo: optionalTrimmed(600),
    cancellationPolicy: z.string().trim().min(10, 'Cancellation policy is required.').max(2000),
  })
  .refine((e) => new Date(e.endAt).getTime() > new Date(e.startAt).getTime(), {
    message: 'End time must be after start time.',
    path: ['endAt'],
  });
  // NOTE: no "start in the future" rule here — new events are validated in
  // createEventAction, while edits of live/reviewed events must be able to fix
  // a typo even once the scheduled start time has passed.

export type EventFormValues = z.infer<typeof eventFormSchema>;

export const ticketTypeFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is required.').max(80),
    description: optionalTrimmed(300),
    priceMinor: minorSchema.max(10_000_000, 'Price looks too large.'),
    currency: z.string().length(3).default('INR'),
    totalInventory: z.coerce
      .number()
      .int('Inventory must be a whole number.')
      .min(1, 'Inventory must be at least 1.')
      .max(100_000),
    minPerOrder: z.coerce.number().int().min(1).default(1),
    maxPerOrder: z.coerce.number().int().min(1).max(20).default(10),
    salesStartAt: z.string().min(1, 'Sales start is required.'),
    salesEndAt: z.string().min(1, 'Sales end is required.'),
    isActive: z.boolean().default(true),
  })
  .refine((t) => new Date(t.salesEndAt) > new Date(t.salesStartAt), {
    message: 'Sales end must be after sales start.',
    path: ['salesEndAt'],
  })
  .refine((t) => t.maxPerOrder >= t.minPerOrder, {
    message: 'Max per order must be ≥ min per order.',
    path: ['maxPerOrder'],
  });

export type TicketTypeFormValues = z.infer<typeof ticketTypeFormSchema>;

/** Admin/event moderation. Rejection requires a reason. */
export const moderationSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('APPROVE'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    decision: z.literal('REJECT'),
    reason: z
      .string()
      .trim()
      .min(5, 'A reason of at least 5 characters is required when rejecting.')
      .max(500),
  }),
  z.object({
    decision: z.literal('UNPUBLISH'),
    reason: z.string().trim().min(5).max(500),
  }),
  z.object({
    decision: z.literal('CANCEL'),
    reason: z.string().trim().min(5, 'A cancellation reason is required.').max(500),
  }),
]);

/** Category management (admin). */
export const categoryFormSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: slugSchema,
  description: optionalTrimmed(300),
  imageUrl: categoryImageRef,
  isActive: z.boolean().default(true),
});
