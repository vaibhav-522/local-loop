import { redirect } from 'next/navigation';
import Link from 'next/link';
import { LayoutDashboard, CalendarPlus, ScanLine, Ticket } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { requireRole } from '@/lib/permissions';

/** Organizer shell — server-side role guard. */
export default async function OrganizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/organizer');
  try {
    requireRole(user, 'ORGANIZER');
  } catch {
    redirect('/');
  }

  const nav = [
    { href: '/organizer', label: 'Overview', icon: LayoutDashboard },
    { href: '/organizer/events', label: 'My events', icon: CalendarPlus },
    { href: '/organizer/check-in', label: 'Check-in', icon: ScanLine },
    { href: '/organizer/bookings', label: 'Bookings', icon: Ticket },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="text-lg font-bold tracking-tight">
            Local<span className="text-brand-600">Loop</span>
          </Link>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">Organizer</span>
          <nav aria-label="Organizer" className="ml-auto flex items-center gap-1">
            {nav.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Icon className="size-4" aria-hidden /> {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
