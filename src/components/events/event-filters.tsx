import Link from 'next/link';
import { SlidersHorizontal, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { filtersToQuery, type EventFilters, SORT_OPTIONS } from '@/schemas/event-filters';

export interface FilterBarData {
  categories: { name: string; slug: string }[];
  cities: { city: string }[];
}

const SORT_LABELS: Record<EventFilters['sort'], string> = {
  soonest: 'Soonest first',
  newest: 'Newest',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
};

/**
 * Event discovery filter bar — a plain GET form, so filters are shareable
 * URLs and work even before hydration. Server re-queries the DB on submit.
 */
export function EventFilters({
  filters,
  data,
  action = '/events',
}: {
  filters: EventFilters;
  data: FilterBarData;
  action?: string;
}) {
  const hasActiveFilters =
    Boolean(filters.q || filters.category || filters.city || filters.from || filters.to) ||
    filters.price !== 'all' ||
    filters.minPrice !== undefined ||
    filters.maxPrice !== undefined;

  return (
    <form
      method="get"
      action={action}
      className="rounded-lg border bg-card p-4 shadow-sm"
      aria-label="Filter events"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="size-4 text-brand-600" aria-hidden /> Filters
        </h2>
        {hasActiveFilters ? (
          <Link
            href={action}
            className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
          >
            <X className="size-3.5" aria-hidden /> Clear all
          </Link>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs font-medium">
          Search
          <Input
            type="search"
            name="q"
            defaultValue={filters.q ?? ''}
            placeholder="Title, venue, city…"
            className="h-9"
          />
        </label>

        <label className="space-y-1 text-xs font-medium">
          Category
          <select
            name="category"
            defaultValue={filters.category ?? ''}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="">All categories</option>
            {data.categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium">
          City
          <select
            name="city"
            defaultValue={filters.city ?? ''}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="">All cities</option>
            {data.cities.map((c) => (
              <option key={c.city} value={c.city}>
                {c.city}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium">
          Sort by
          <select
            name="sort"
            defaultValue={filters.sort}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium">
          From date
          <Input
            type="date"
            name="from"
            defaultValue={filters.from ?? ''}
            className="h-10"
          />
        </label>

        <label className="space-y-1 text-xs font-medium">
          To date
          <Input type="date" name="to" defaultValue={filters.to ?? ''} className="h-10" />
        </label>

        <label className="space-y-1 text-xs font-medium">
          Price
          <select
            name="price"
            defaultValue={filters.price}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="all">Free & paid</option>
            <option value="free">Free only</option>
            <option value="paid">Paid only</option>
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs font-medium">
            Min ₹
            <Input
              type="number"
              name="minPrice"
              min={0}
              defaultValue={filters.minPrice ?? ''}
              placeholder="0"
              className="h-10"
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Max ₹
            <Input
              type="number"
              name="maxPrice"
              min={0}
              defaultValue={filters.maxPrice ?? ''}
              placeholder="Any"
              className="h-10"
            />
          </label>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700"
        >
          Apply filters
        </button>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {filters.page > 1 ? `Page ${filters.page}` : 'Shareable URL — copy it any time'}
        </p>
      </div>
      {/* Preserve fields not represented above */}
      {filters.page > 1 ? <input type="hidden" name="page" value={filters.page} /> : null}
    </form>
  );
}

/** Compact query builder for current filter state (used to build nav links). */
export function currentQueryString(filters: Partial<EventFilters>): string {
  const q = new URLSearchParams(filtersToQuery(filters)).toString();
  return q ? `?${q}` : '';
}
