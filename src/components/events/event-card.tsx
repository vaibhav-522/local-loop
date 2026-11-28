import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { EventPoster } from '@/components/events/event-poster';
import { PriceDisplay } from '@/components/events/price-display';
import { StatusBadge } from '@/components/events/status-badge';
import { DateTimeDisplay } from '@/components/ui/date-time-display';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface EventCardData {
  slug: string;
  title: string;
  posterUrl: string | null;
  city: string;
  venueName: string;
  startAt: Date;
  timezone: string;
  status?: string;
  isFeatured?: boolean;
  category?: { name: string; slug: string } | null;
  minPriceMinor?: number | null;
}

/** Discoverable event card used in grids, carousels and home sections. */
export function EventCard({
  event,
  className,
  priority = false,
}: {
  event: EventCardData;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Link
      href={`/events/${event.slug}`}
      className={cn(
        'group flex flex-col overflow-hidden rounded-lg border bg-card shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <div className="relative">
        <EventPoster
          src={event.posterUrl}
          alt={`${event.title} poster`}
          slug={event.slug}
          priority={priority}
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {event.isFeatured ? (
            <Badge className="bg-brand-600 text-white hover:bg-brand-600">Featured</Badge>
          ) : null}
          {event.status && event.status !== 'PUBLISHED' ? (
            <StatusBadge status={event.status as never} />
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {event.category ? (
          <span className="text-xs font-medium uppercase tracking-wide text-brand-600">
            {event.category.name}
          </span>
        ) : null}
        <h3 className="line-clamp-2 font-semibold leading-snug transition-colors group-hover:text-brand-700">
          {event.title}
        </h3>
        <DateTimeDisplay
          startAt={event.startAt}
          timezone={event.timezone}
          mode="full"
          className="text-sm text-muted-foreground"
        />
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            {event.venueName}, {event.city}
          </span>
        </span>
        <div className="mt-auto pt-1">
          <PriceDisplay fromMinor={event.minPriceMinor ?? 0} />
        </div>
      </div>
    </Link>
  );
}
