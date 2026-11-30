'use client';

import { cn } from '@/lib/utils';

/**
 * Event poster with a deterministic local fallback.
 * Seed posters are local SVG files (/images/events/<slug>.svg) which do not
 * benefit from Next's raster optimizer, so they render via <img>; the muted
 * background + alt text cover the (impossible-by-seed) missing-file case.
 */
export function EventPoster({
  src,
  alt,
  slug,
  className,
  priority = false,
}: {
  src?: string | null;
  alt: string;
  slug: string;
  className?: string;
  priority?: boolean;
}) {
  const resolved = src && src.length > 0 ? src : `/images/events/${slug}.svg`;

  return (
    <div className={cn('relative aspect-[16/10] overflow-hidden bg-muted', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local SVG poster */}
      <img
        src={resolved}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onError={(e) => {
          // Missing/hostile posterUrl falls back to the checked-in placeholder
          // instead of leaving a broken-image box.
          const img = e.currentTarget;
          if (!img.src.endsWith('/images/placeholders/default.svg')) {
            img.src = '/images/placeholders/default.svg';
          }
        }}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}
