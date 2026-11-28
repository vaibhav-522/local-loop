import type { ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

/**
 * Generic server-side DataTable with loading skeleton, empty state and
 * pagination. Rows come from the database — never from client arrays.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  page,
  totalPages,
  basePath,
  searchParams,
  isLoading = false,
  className,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  caption?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  page?: number;
  totalPages?: number;
  basePath?: string;
  searchParams?: Record<string, string>;
  isLoading?: boolean;
  className?: string;
}) {
  if (isLoading) {
    return (
      <div role="status" aria-label="Loading table" className="space-y-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          {caption ? (
            <caption className="sr-only">{caption}</caption>
          ) : null}
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              {columns.map((c) => (
                <th
                  key={c.header}
                  scope="col"
                  className={cn('px-4 py-3 font-medium', c.className)}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b last:border-0 hover:bg-muted/40">
                {columns.map((c) => (
                  <td key={c.header} className={cn('px-4 py-3 align-middle', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page && totalPages && basePath ? (
        <Pagination
          page={page}
          totalPages={totalPages}
          basePath={basePath}
          searchParams={searchParams}
        />
      ) : null}
    </div>
  );
}
