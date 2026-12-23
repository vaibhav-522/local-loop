import type { Metadata } from 'next';
import { requirePageRole } from '@/lib/page-guards';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { EventForm } from '@/components/organizer/event-form';

export const metadata: Metadata = { title: 'New event' };

export default async function NewEventPage() {
  await requirePageRole('ORGANIZER');
  await getSessionUser(); // guarded by the organizer layout
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true },
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Create an event</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Start as a draft. Add ticket types, then submit it for review.
        </p>
      </div>
      <EventForm categories={categories} />
    </div>
  );
}
