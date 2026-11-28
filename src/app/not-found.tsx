import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted">
        <Compass className="size-6 text-muted-foreground" aria-hidden />
      </div>
      <h1 className="text-3xl font-semibold tracking-tight">404 — page not found</h1>
      <p className="max-w-md text-muted-foreground">
        The page you are looking for does not exist, was unpublished, or the link is broken.
      </p>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/events">Browse events</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Back home</Link>
        </Button>
      </div>
    </div>
  );
}
