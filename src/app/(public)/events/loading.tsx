import { LoadingSkeleton } from '@/components/ui/loading-skeleton';

export default function EventsLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div role="status" aria-label="Loading events" className="space-y-6">
        <div className="h-9 w-64 animate-pulse rounded-md bg-muted" />
        <div className="h-40 w-full animate-pulse rounded-lg bg-muted" />
        <LoadingSkeleton count={8} />
        <span className="sr-only">Loading events…</span>
      </div>
    </div>
  );
}
