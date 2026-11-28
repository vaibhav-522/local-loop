import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { EventListing } from '@/components/events/event-listing';
import { parseEventFilters } from '@/schemas/event-filters';

export const metadata: Metadata = {
  title: 'Discover events',
  description: 'Search and filter local events by category, city, date and price.',
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseEventFilters(params);

  // Site-wide city cookie applies when the URL doesn't pin a city.
  if (!filters.city) {
    const jar = await cookies();
    const city = jar.get('ll_city')?.value;
    if (city) filters.city = decodeURIComponent(city);
  }

  return (
    <EventListing
      initialFilters={filters}
      title="Discover events"
      description="Find live music, comedy, food festivals and workshops near you — with free, paid and everything in between."
      basePath="/events"
    />
  );
}
