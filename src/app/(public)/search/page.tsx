import type { Metadata } from 'next';
import { EventListing } from '@/components/events/event-listing';
import { parseEventFilters } from '@/schemas/event-filters';

export const metadata: Metadata = {
  title: 'Search events',
  description: 'Search local events by keyword.',
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseEventFilters(params);

  if (!filters.city) {
    const { cookies } = await import('next/headers');
    const jar = await cookies();
    const city = jar.get('ll_city')?.value;
    if (city) filters.city = decodeURIComponent(city);
  }

  const q = filters.q?.trim();
  return (
    <EventListing
      initialFilters={filters}
      title={q ? `Search results for “${q}”` : 'Search events'}
      description={q ? undefined : 'Search across titles, venues and organisers.'}
      basePath="/search"
    />
  );
}
