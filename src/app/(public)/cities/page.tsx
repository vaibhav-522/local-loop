import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Cities',
  description: 'Browse local events by city across India.',
};

export default async function CitiesPage() {
  const cities = await prisma.event.findMany({
    where: { status: 'PUBLISHED' },
    distinct: ['city'],
    orderBy: { city: 'asc' },
    select: { city: true },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Cities</h1>
        <p className="mt-1 text-sm text-muted-foreground">Events happening in your city.</p>
      </div>
      {cities.length === 0 ? (
        <EmptyState title="No cities yet" />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {cities.map((c) => (
            <Link
              key={c.city}
              href={`/cities/${c.city.toLowerCase()}`}
              className="group rounded-lg border bg-card p-5 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="block text-lg font-semibold group-hover:text-brand-700">{c.city}</span>
              <span className="mt-1 block text-sm text-muted-foreground">Local events →</span>
            </Link>
          ))}
        </div>
      )}
      <div className="mt-8">
        <Button variant="outline" asChild>
          <Link href="/events">Browse all events</Link>
        </Button>
      </div>
    </div>
  );
}
