import { LoadingSkeleton } from '@/components/ui/loading-skeleton';

/** Route-level loading state (server components suspend on data fetch). */
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 h-8 w-64 animate-pulse rounded-md bg-muted" />
      <LoadingSkeleton count={8} />
    </div>
  );
}
