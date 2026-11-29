import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleCheck, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Booking confirmed' };

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; tickets?: string }>;
}) {
  const { ref, tickets } = await searchParams;
  const ticketCodes = tickets ? tickets.split(',').filter(Boolean) : [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="rounded-lg border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-success/15">
          <CircleCheck className="size-7 text-success" aria-hidden />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">You&apos;re going!</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your booking is confirmed. Your digital tickets are ready — no real payment was charged
          (simulation mode).
        </p>

        {ref ? (
          <p className="mt-6 rounded-md bg-muted px-4 py-3 text-sm">
            Booking reference: <span className="font-mono font-semibold">{ref}</span>
          </p>
        ) : null}

        {ticketCodes.length > 0 ? (
          <div className="mt-6 text-left">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Ticket className="size-4" aria-hidden /> Your tickets
            </h2>
            <ul className="space-y-1.5">
              {ticketCodes.map((code) => (
                <li key={code} className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="font-mono text-sm">{code}</span>
                  <Link
                    href={`/tickets/${encodeURIComponent(code)}`}
                    className="text-sm font-medium text-brand-600 hover:underline"
                  >
                    View ticket
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/my-bookings">View my bookings</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/events">Discover more events</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
