import { prisma } from '@/lib/prisma';
import type { EventFilters } from '@/schemas/event-filters';
import {
  buildEventOrderBy,
  buildEventWhere,
  cardSelect,
  toEventCard,
  type EventQueryOptions,
} from './queries';
import type { EventCardData } from '@/components/events/event-card';

export const EVENT_PAGE_SIZE = 12;

export interface EventListResult {
  events: EventCardData[];
  total: number;
  page: number;
  totalPages: number;
}

/** Server-side paginated event listing (DB-backed, no client filtering). */
export async function listEvents(
  filters: EventFilters,
  options: EventQueryOptions = {},
): Promise<EventListResult> {
  const where = buildEventWhere(filters, options);
  const orderBy = buildEventOrderBy(filters.sort);
  const page = Math.max(1, filters.page);
  const skip = (page - 1) * EVENT_PAGE_SIZE;

  const [total, rows] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({
      where,
      orderBy,
      select: cardSelect,
      skip,
      take: EVENT_PAGE_SIZE,
    }),
  ]);

  return {
    events: rows.map(toEventCard),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / EVENT_PAGE_SIZE)),
  };
}

/** A few related events for an event detail page (same category, excludes self). */
export async function listRelatedEvents(
  eventId: string,
  categoryId: string,
  limit = 4,
): Promise<EventCardData[]> {
  const rows = await prisma.event.findMany({
    where: {
      id: { not: eventId },
      categoryId,
      status: 'PUBLISHED',
      publishedAt: { not: null },
    },
    orderBy: { startAt: 'asc' },
    take: limit,
    select: cardSelect,
  });
  return rows.map(toEventCard);
}
