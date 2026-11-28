import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { EventListing } from '@/components/events/event-listing';
import type { EventFilters } from '@/schemas/event-filters';

export const metadata: Metadata = {
  title: 'City events',
  description: 'Events happening in this city.',
};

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

export default async function CityDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Resolve the requested city (case-insensitive) to a real display name.
  const city = await prisma.event.findFirst({
    where: {
      status: 'PUBLISHED',
      city: { equals: decodeURIComponent(slug), mode: 'insensitive' },
    },
    select: { city: true },
  });

  if (!city) notFound();

  const filters: EventFilters = { ...DEFAULT_FILTERS, city: city.city };

  return (
    <EventListing
      initialFilters={filters}
      title={`Events in ${city.city}`}
      description="Discover what’s on in this city this season."
      basePath="/cities"
    />
  );
}
