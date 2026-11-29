import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/page-guards';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { CurrencyDisplay } from '@/components/ui/currency-display';
import { StatusBadge } from '@/components/events/status-badge';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Admin dashboard' };

export default async function AdminHomePage() {
  await requireAdminPage();
  const [users, events, bookings, revenue, categories, auditCount] = await Promise.all([
    prisma.user.count(),
    prisma.event.count(),
    prisma.booking.count(),
    prisma.payment.aggregate({ where: { status: 'SUCCEEDED' }, _sum: { amountMinor: true } }),
    prisma.category.count(),
    prisma.auditLog.count(),
  ]);
  const pending = await prisma.event.count({ where: { status: 'SUBMITTED' } });

  const stats = [
    { label: 'Users', value: users },
    { label: 'Events', value: events },
    { label: 'Bookings', value: bookings },
    { label: 'Categories', value: categories },
    { label: 'Audit entries', value: auditCount },
  ];

  const recentEvents = await prisma.event.findMany({
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { id: true, title: true, status: true, city: true },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Admin overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">Platform-wide health and moderation queue.</p>
        </div>
        <Button asChild variant="outline">
          <a href="/admin/export" download>Export bookings (CSV)</a>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border bg-card p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{s.value}</p>
          </div>
        ))}
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Simulated revenue</p>
          <p className="mt-1 text-2xl font-bold">
            <CurrencyDisplay amountMinor={revenue._sum.amountMinor ?? 0} freeLabel="₹0" />
          </p>
        </div>
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pending review</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{pending}</p>
          <Link href="/admin/moderation" className="mt-1 inline-block text-xs font-medium text-brand-600 hover:underline">
            Review events →
          </Link>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Recent events</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-4 py-3 text-left">Event</th><th className="px-4 py-3 text-left">Status</th><th className="px-4 py-3 text-left">City</th></tr>
            </thead>
            <tbody className="divide-y">
              {recentEvents.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 font-medium">{e.title}</td>
                  <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                  <td className="px-4 py-3 text-muted-foreground">{e.city}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
