import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { CheckoutFlow, type CheckoutTicketType } from '@/components/booking/checkout-flow';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Reserve tickets and complete a simulated payment.',
};

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ eventSlug: string }>;
}) {
  const { eventSlug } = await params;

  const event = await prisma.event.findFirst({
    where: { slug: eventSlug, status: 'PUBLISHED', publishedAt: { not: null } },
    include: { ticketTypes: { where: { isActive: true }, orderBy: { priceMinor: 'asc' } } },
  });
  if (!event) notFound();

  const user = await getSessionUser();
  let profile: { name: string; email: string; phone: string | null } | null = null;
  if (user) {
    profile = await prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, email: true, phone: true },
    });
  }

  const now = new Date();
  const tickets: CheckoutTicketType[] = event.ticketTypes
    .filter((t) => now >= t.salesStartAt && now <= t.salesEndAt)
    .map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      priceMinor: t.priceMinor,
      available: Math.max(0, t.totalInventory - t.soldCount - t.reservedCount),
      minPerOrder: t.minPerOrder,
      maxPerOrder: t.maxPerOrder,
    }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        href={`/events/${event.slug}`}
        className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        ← Back to event
      </Link>

      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Checkout</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Booking tickets for <span className="font-medium text-foreground">{event.title}</span>
        </p>
      </div>

      <CheckoutFlow
        event={{
          slug: event.slug,
          title: event.title,
          venueName: event.venueName,
          city: event.city,
          startAt: event.startAt.toISOString(),
          timezone: event.timezone,
          currency: event.ticketTypes[0]?.currency ?? 'INR',
        }}
        tickets={tickets}
        defaultName={profile?.name}
        defaultEmail={profile?.email}
        defaultPhone={profile?.phone ?? undefined}
        idempotencyKey={randomUUID()}
        paymentKey={randomUUID()}
      />
    </div>
  );
}
