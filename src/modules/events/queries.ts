import type { Prisma } from '@/generated/prisma/client';
import { dateRangeToUtcBounds } from '@/lib/dates';
import type { EventFilters } from '@/schemas/event-filters';
import type { EventCardData } from '@/components/events/event-card';

/**
 * Database-backed event search/filter builder.
 * All filtering happens in PostgreSQL — the browser never decides visibility.
 */

export interface EventQueryOptions {
  /** Restrict to publicly visible events (default true for public pages). */
  publishedOnly?: boolean;
  city?: string; // city cookie (site-wide selector)
}

/** Build the WHERE clause for public event discovery. */
export function buildEventWhere(
  filters: Partial<EventFilters>,
  options: EventQueryOptions = {},
): Prisma.EventWhereInput {
  const { publishedOnly = true, city } = options;
  const where: Prisma.EventWhereInput = {};

  if (publishedOnly) {
    where.status = 'PUBLISHED';
    where.publishedAt = { not: null };
  }

  // Full-text-ish search across title, summary, description, venue and city.
  if (filters.q && filters.q.trim().length > 0) {
    const q = filters.q.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { summary: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { venueName: { contains: q, mode: 'insensitive' } },
      { city: { contains: q, mode: 'insensitive' } },
      { organizer: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }
  if (filters.category) {
    where.category = { slug: filters.category };
  }

  // City filter: explicit query param wins over the site-wide cookie.
  const cityFilter = filters.city ?? city;
  if (cityFilter) {
    where.city = { equals: cityFilter, mode: 'insensitive' };
  }

  const bounds = dateRangeToUtcBounds(filters.from, filters.to);
  if (bounds.gte || bounds.lte) {
    where.startAt = {};
    if (bounds.gte) where.startAt.gte = bounds.gte;
    if (bounds.lte) where.startAt.lte = bounds.lte;
  }

  // Free vs paid, price range and "at least one active ticket type":
  // price uses the denormalized Event.minPriceMinor (indexed, DB-backed).
  const ticketSome: { isActive: true } = { isActive: true };
  where.ticketTypes = { some: ticketSome };

  if (filters.price === 'free') {
    where.minPriceMinor = 0;
  } else if (filters.price === 'paid') {
    where.minPriceMinor = { gt: 0 };
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const range: { gte?: number; lte?: number } = {};
    if (filters.minPrice !== undefined) range.gte = Math.round(filters.minPrice * 100);
    if (filters.maxPrice !== undefined) range.lte = Math.round(filters.maxPrice * 100);
    where.minPriceMinor = range;
  }

  return where;
}

/** Sort ordering for discovery pages (price uses denormalized minPriceMinor). */
export function buildEventOrderBy(
  sort: EventFilters['sort'],
): Prisma.EventOrderByWithRelationInput {
  switch (sort) {
    case 'newest':
      return { createdAt: 'desc' };
    case 'price-asc':
      return { minPriceMinor: 'asc', startAt: 'asc' };
    case 'price-desc':
      return { minPriceMinor: 'desc', startAt: 'asc' };
    case 'soonest':
    default:
      return { startAt: 'asc' };
  }
}

/** Shared select for card-shaped event data (avoids N+1 and over-fetching). */
export const cardSelect = {
  slug: true,
  title: true,
  posterUrl: true,
  city: true,
  venueName: true,
  startAt: true,
  timezone: true,
  isFeatured: true,
  status: true,
  minPriceMinor: true,
  category: { select: { name: true, slug: true } },
} satisfies Prisma.EventSelect;

type CardRow = Prisma.EventGetPayload<{ select: typeof cardSelect }>;

/** Map a selected event row into the EventCard shape. */
export function toEventCard(row: CardRow): EventCardData {
  return {
    slug: row.slug,
    title: row.title,
    posterUrl: row.posterUrl,
    city: row.city,
    venueName: row.venueName,
    startAt: row.startAt,
    timezone: row.timezone,
    isFeatured: row.isFeatured,
    status: row.status,
    category: row.category,
    minPriceMinor: row.minPriceMinor,
  };
}
