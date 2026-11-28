import { cn } from '@/lib/utils';
import { EventCard, type EventCardData } from '@/components/events/event-card';
import { EmptyState } from '@/components/ui/empty-state';

/** Responsive event grid with a proper empty state. */
export function EventGrid({
  events,
  emptyTitle = 'No events found',
  emptyDescription,
  emptyActionLabel,
  emptyActionHref,
  className,
}: {
  events: EventCardData[];
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  emptyActionHref?: string;
  className?: string;
}) {
  if (events.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={emptyActionLabel}
        actionHref={emptyActionHref}
      />
    );
  }
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
        className,
      )}
    >
      {events.map((e) => (
        <EventCard key={e.slug} event={e} />
      ))}
    </div>
  );
}
