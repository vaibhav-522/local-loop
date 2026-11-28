'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Global error boundary — safe message only, never stack traces. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Structured, non-sensitive logging for developers.
    console.error('[local-loop] render error', error.digest ?? error.message);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10">
        <RefreshCw className="size-6 text-destructive" aria-hidden />
      </div>
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        An unexpected error occurred{error.digest ? ` (ref: ${error.digest})` : ''}. Your data
        is safe — try again.
      </p>
      <div className="flex gap-2">
        <Button onClick={reset}>
          <RefreshCw aria-hidden /> Try again
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">
            <Home aria-hidden /> Back home
          </Link>
        </Button>
      </div>
    </div>
  );
}
