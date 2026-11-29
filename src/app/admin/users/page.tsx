import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/page-guards';
import { prisma } from '@/lib/prisma';
import { UserAdminForm } from '@/components/admin/user-admin-form';

export const metadata: Metadata = { title: 'Users' };

export default async function AdminUsersPage() {
  await requireAdminPage();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      _count: { select: { bookings: true, events: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Users</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Manage roles and account status. Changes require an audit reason.
      </p>

      <div className="mt-6 overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">User</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Bookings</th>
              <th className="px-4 py-3 text-right">Events</th>
              <th className="px-4 py-3 text-left">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </td>
                <td className="px-4 py-3"><span className="rounded-full bg-muted px-2 py-0.5 text-xs">{u.role}</span></td>
                <td className="px-4 py-3">
                  <span className={u.isActive ? 'text-success' : 'text-destructive'}>
                    {u.isActive ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{u._count.bookings}</td>
                <td className="px-4 py-3 text-right tabular-nums">{u._count.events}</td>
                <td className="px-4 py-3"><UserAdminForm userId={u.id} role={u.role} isActive={u.isActive} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
