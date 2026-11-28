import Link from 'next/link';
import { Ticket } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
        Stage 3 in progress — the full discovery experience lands here
      </span>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        Discover local events with LocalLoop
      </h1>
      <p className="max-w-xl text-muted-foreground">
        Find live music, comedy, food fests and workshops near you, book in seconds, and carry
        your tickets as scannable QR codes.
      </p>
      <Link
        href="/events"
        className="inline-flex h-12 items-center gap-2 rounded-md bg-brand-600 px-6 text-base font-medium text-white shadow-sm hover:bg-brand-700"
      >
        <Ticket className="size-5" aria-hidden /> Browse events
      </Link>
    </div>
  );
}
