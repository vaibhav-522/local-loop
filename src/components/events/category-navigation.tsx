import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface CategoryNavData {
  name: string;
  slug: string;
  imageUrl?: string | null;
}

/** Horizontal category chips (homepage + discovery pages). */
export function CategoryNavigation({
  categories,
  activeSlug,
  className,
}: {
  categories: CategoryNavData[];
  activeSlug?: string;
  className?: string;
}) {
  if (categories.length === 0) return null;
  return (
    <nav
      aria-label="Event categories"
      className={cn('flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]', className)}
    >
      {categories.map((c) => {
        const active = c.slug === activeSlug;
        return (
          <Link
            key={c.slug}
            href={`/categories/${c.slug}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group flex shrink-0 flex-col items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            )}
          >
            <span
              className={cn(
                'flex size-16 items-center justify-center overflow-hidden rounded-full border-2 transition-all sm:size-20',
                active ? 'border-brand-600' : 'border-transparent group-hover:border-brand-200',
              )}
            >
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- local SVG art
                <img src={c.imageUrl} alt="" className="size-full object-cover" />
              ) : (
                <span className="size-full bg-muted" />
              )}
            </span>
            <span
              className={cn(
                'whitespace-nowrap text-sm',
                active ? 'font-semibold text-brand-700' : 'text-muted-foreground',
              )}
            >
              {c.name}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
