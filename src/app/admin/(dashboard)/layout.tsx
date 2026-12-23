import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, CalendarCheck, Users, Tags, Settings, ScrollText } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { requireRole } from '@/lib/permissions';

const NAV = [
  { href: '/admin', label: 'Overview', icon: ShieldCheck },
  { href: '/admin/moderation', label: 'Moderation', icon: CalendarCheck },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/categories', label: 'Categories', icon: Tags },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
  { href: '/admin/audit', label: 'Audit log', icon: ScrollText },
];

/** Admin shell — server-side role guard (ADMIN only). */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin');
  try {
    requireRole(user, 'ADMIN');
    // requireRole lets ADMIN through any role list, but we require an actual admin.
    if (user.role !== 'ADMIN') redirect('/');
  } catch {
    redirect('/');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="text-lg font-bold tracking-tight">
            Local<span className="text-brand-600">Loop</span>
          </Link>
          <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">Admin</span>
          <nav aria-label="Admin" className="ml-auto flex flex-wrap items-center gap-0.5">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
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
