import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/page-guards';
import { prisma } from '@/lib/prisma';
import { CategoryForm } from '@/components/admin/category-form';
import { StatusBadge } from '@/components/events/status-badge';

export const metadata: Metadata = { title: 'Categories' };

export default async function AdminCategoriesPage() {
  await requireAdminPage();
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true, name: true, slug: true, description: true, imageUrl: true, isActive: true,
      _count: { select: { events: true } },
    },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Categories</h1>
      <p className="mt-1 text-sm text-muted-foreground">Add or edit event categories.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-2">
          {categories.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
              <div>
                <p className="font-medium">{c.name} <span className="text-xs text-muted-foreground">/{c.slug}</span></p>
                <p className="text-xs text-muted-foreground">{c.description ?? '—'} · {c._count.events} event(s)</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={c.isActive ? 'PUBLISHED' : 'UNPUBLISHED'} />
                <CategoryForm initial={{ ...c, description: c.description ?? '', imageUrl: c.imageUrl ?? '' }} />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg border bg-card p-5">
          <h2 className="mb-3 text-sm font-semibold">New category</h2>
          <CategoryForm />
        </div>
      </div>
    </div>
  );
}
