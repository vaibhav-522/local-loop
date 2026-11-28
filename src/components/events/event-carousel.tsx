import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EventCard, type EventCardData } from '@/components/events/event-card';

/**
 * EventCarousel — horizontally scrollable row of event cards.
 * Pure CSS scroll-snap + anchor buttons (no client JS needed).
 */
export function EventCarousel({
  events,
  title,
  href,
  hrefLabel = 'View all',
}: {
  events: EventCardData[];
  title: string;
  href?: string;
  hrefLabel?: string;
}) {
  if (events.length === 0) return null;

  return (
    <section aria-label={title} className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
        <div className="flex items-center gap-2">
          {href ? (
            <a
              href={href}
              className="text-sm font-medium text-brand-600 hover:underline"
            >
              {hrefLabel} →
            </a>
          ) : null}
          <div className="hidden gap-1 sm:flex">
            <a
              href={`#${title.replace(/\s+/g, '-').toLowerCase()}-start`}
              aria-label={`Scroll ${title} to start`}
              className="flex size-8 items-center justify-center rounded-full border bg-card hover:bg-muted"
            >
              <ChevronLeft className="size-4" />
            </a>
            <a
              href={`#${title.replace(/\s+/g, '-').toLowerCase()}-end`}
              aria-label={`Scroll ${title} to end`}
              className="flex size-8 items-center justify-center rounded-full border bg-card hover:bg-muted"
            >
              <ChevronRight className="size-4" />
            </a>
          </div>
        </div>
      </div>
      <div
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 [scrollbar-width:thin]"
        id={`${title.replace(/\s+/g, '-').toLowerCase()}-start`}
      >
        {events.map((e) => (
          <div
            key={e.slug}
            className="w-[280px] shrink-0 snap-start sm:w-[320px]"
          >
            <EventCard event={e} className="h-full" />
          </div>
        ))}
        <span
          id={`${title.replace(/\s+/g, '-').toLowerCase()}-end`}
          aria-hidden
          className="w-1 shrink-0"
        />
      </div>
    </section>
  );
}
