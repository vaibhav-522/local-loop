'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export interface SidebarLink {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

/** Shared sidebar for /organizer and /admin dashboards. */
export function DashboardSidebar({
  title,
  links,
  className,
}: {
  title: string;
  links: SidebarLink[];
  className?: string;
}) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        'flex w-full shrink-0 flex-col gap-1 border bg-card p-3 md:w-56 md:border-0 md:bg-transparent md:p-0',
        className,
      )}
    >
      <p className="mb-2 hidden px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:block">
        {title}
      </p>
      <nav aria-label={title} className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
        {links.map((l) => {
          const active =
            pathname === l.href ||
            (l.href !== '/organizer' && l.href !== '/admin' && pathname.startsWith(l.href));
          const Icon = l.icon;
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="size-4" />
              {l.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
