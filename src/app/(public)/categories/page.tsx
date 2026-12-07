import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';

export const metadata: Metadata = {
  title: 'Categories',
  description: 'Browse Ticket Booking events by category.',
};

export default async function CategoriesPage() {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, slug: true, description: true, imageUrl: true },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Categories</h1>
        <p className="mt-1 text-sm text-muted-foreground">Browse events by topic.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <li key={c.id}>
            <a
              href={`/categories/${c.slug}`}
              className="group flex items-start gap-4 rounded-lg border bg-card p-4 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local SVG placeholder */}
              <img
                src={c.imageUrl ?? `/images/placeholders/${c.slug}.svg`}
                alt=""
                className="size-14 rounded-full object-cover"
              />
              <span>
                <span className="block font-semibold group-hover:text-brand-700">{c.name}</span>
                {c.description ? (
                  <span className="mt-0.5 block text-sm text-muted-foreground">{c.description}</span>
                ) : null}
                <span className="mt-1 block text-xs font-medium text-brand-600 group-hover:underline">
                  View events →
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
