import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Payment not completed' };

export default async function CheckoutFailedPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="rounded-lg border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-destructive/15">
          <CircleX className="size-7 text-destructive" aria-hidden />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Payment not completed</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your booking was not confirmed and no tickets were issued. Any inventory hold has been
          released so you can try again.
        </p>

        {ref ? (
          <p className="mt-6 rounded-md bg-muted px-4 py-3 text-sm">
            Booking reference: <span className="font-mono font-semibold">{ref}</span>
          </p>
        ) : null}

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/events">Browse events</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/my-bookings">My bookings</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
