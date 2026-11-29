import { z } from 'zod';

/** Shareable URL query-parameter filters for /events, /search, category & city pages. */

export const SORT_OPTIONS = ['soonest', 'newest', 'price-asc', 'price-desc'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const eventFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
    .optional(),
  price: z.enum(['all', 'free', 'paid']).default('all'),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(SORT_OPTIONS).default('soonest'),
  page: z.coerce.number().int().min(1).default(1),
});

export type EventFilters = z.infer<typeof eventFilterSchema>;

/** Parse raw searchParams (Next.js) into validated filters. */
export function parseEventFilters(
  params: Record<string, string | string[] | undefined>,
): EventFilters {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    // Empty strings come from GET forms submitting blank inputs (e.g. `from=`);
    // treat them as "no filter" so optional date/number fields don't fail Zod.
    if (typeof v === 'string' && v !== '') flat[k] = v;
    else if (Array.isArray(v) && typeof v[0] === 'string' && v[0] !== '') flat[k] = v[0];
  }
  return eventFilterSchema.parse(flat);
}

/** Build a querystring object back out of filters (empty values omitted). */
export function filtersToQuery(filters: Partial<EventFilters>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === '' || v === 'all') continue;
    if (k === 'page' && (v === 1 || v === '1')) continue;
    if (k === 'sort' && v === 'soonest') continue;
    out[k] = String(v);
  }
  return out;
}
