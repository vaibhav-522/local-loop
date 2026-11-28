import type { LucideIcon } from 'lucide-react';
import { CalendarX2 } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Friendly empty result state with an optional action. */
export function EmptyState({
  title,
  description,
  icon: Icon = CalendarX2,
  actionLabel,
  actionHref,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
        <Icon className="size-6 text-muted-foreground" aria-hidden />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {actionLabel && actionHref ? (
        <Button asChild variant="outline" className="mt-5">
          <Link href={actionHref}>{actionLabel}</Link>
        </Button>
      ) : null}
    </div>
  );
}
