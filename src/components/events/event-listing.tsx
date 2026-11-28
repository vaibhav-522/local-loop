import { cookies } from 'next/headers';
import { EventFilters as FilterBar } from '@/components/events/event-filters';
import { EventGrid } from '@/components/events/event-grid';
import { Pagination } from '@/components/ui/pagination';
import { listEvents } from '@/modules/events/list-events';
import { prisma } from '@/lib/prisma';
import { filtersToQuery, type EventFilters } from '@/schemas/event-filters';

const DEFAULT_FILTERS: EventFilters = {
  q: '',
  category: '',
  city: '',
  from: undefined,
  to: undefined,
  price: 'all',
  minPrice: undefined,
  maxPrice: undefined,
  sort: 'soonest',
  page: 1,
};

export const DISCOVERY_PAGE_SIZE = 12;

export interface EventListingProps {
  /** Parsed query filters; defaults used for share links. */
  initialFilters?: EventFilters;
  /** Heading context (used for h1 + summary text). */
  title?: string;
  description?: string;
  /** Canonical listing path (used for pagination links). */
  basePath?: string;
}

/**
 * Server-rendered event discovery listing (shared by /events and /search).
 * Queries the database; renders filter bar, grid and pagination.
 */
export async function EventListing({
  initialFilters,
  title = 'Discover events',
  description,
  basePath = '/events',
}: EventListingProps) {
  const filters: EventFilters = initialFilters ?? { ...DEFAULT_FILTERS };

  // Site-wide city cookie applies when the URL doesn't pin a city.
  let cityFilter = filters.city;
  if (!cityFilter) {
    const jar = await cookies();
    const cookieCity = jar.get('ll_city')?.value;
    if (cookieCity) cityFilter = decodeURIComponent(cookieCity);
  }
  const effectiveFilters: EventFilters = { ...filters, city: cityFilter };

  const [result, barData] = await Promise.all([
    listEvents(effectiveFilters),
    (async () => ({
      categories: await prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { name: true, slug: true },
      }),
      cities: await prisma.event.findMany({
        where: { status: 'PUBLISHED' },
        distinct: ['city'],
        orderBy: { city: 'asc' },
        select: { city: true },
      }),
    }))(),
  ]);

  const heading = title;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h1>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
        <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
          {result.total} event{result.total === 1 ? '' : 's'} found
        </p>
      </div>

      <div className="space-y-6">
        <FilterBar filters={effectiveFilters} data={barData} />
        <EventGrid
          events={result.events}
          emptyTitle="No events match these filters"
          emptyDescription="Try widening your date range, clearing the city, or searching a different term."
          emptyActionLabel="Clear filters and browse all"
          emptyActionHref="/events"
        />
        {result.totalPages > 1 ? (
          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            basePath={basePath}
            searchParams={filtersToQuery(effectiveFilters)}
          />
        ) : null}
      </div>
    </div>
  );
}
