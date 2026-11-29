import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/page-guards';
import { prisma } from '@/lib/prisma';
import { DateTimeDisplay } from '@/components/ui/date-time-display';

export const metadata: Metadata = { title: 'Audit log' };

export default async function AdminAuditPage() {
  await requireAdminPage();
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { actor: { select: { name: true, email: true } } },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Audit log</h1>
      <p className="mt-1 text-sm text-muted-foreground">Immutable record of administrative and moderation actions.</p>

      <div className="mt-6 overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">When</th>
              <th className="px-4 py-3 text-left">Actor</th>
              <th className="px-4 py-3 text-left">Action</th>
              <th className="px-4 py-3 text-left">Entity</th>
              <th className="px-4 py-3 text-left">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {logs.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No audit entries yet.</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    <DateTimeDisplay startAt={l.createdAt} timezone="UTC" />
                  </td>
                  <td className="px-4 py-3">{l.actor?.name ?? 'System'}</td>
                  <td className="px-4 py-3"><span className="font-mono text-xs">{l.action}</span></td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{l.entityType}:{l.entityId.slice(0, 12)}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {l.metadata ? JSON.stringify(l.metadata).slice(0, 120) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
