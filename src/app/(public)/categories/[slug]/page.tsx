import type { Metadata } from 'next';
import { EventListing } from '@/components/events/event-listing';
import type { EventFilters } from '@/schemas/event-filters';
import { prisma } from '@/lib/prisma';

export const metadata: Metadata = {
  title: 'Category events',
  description: 'Events in this category.',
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

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const category = await prisma.category.findUnique({ where: { slug } });
  const heading = category ? category.name : 'Events';

  const filters: EventFilters = { ...DEFAULT_FILTERS, category: category?.slug ?? '' };

  return (
    <EventListing
      initialFilters={filters}
      title={heading}
      description={category ? `Events in the ${category.name} category.` : undefined}
      basePath="/categories"
    />
  );
}
