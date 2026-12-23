import Link from 'next/link';

/**
 * Minimal centred shell shared by every sign-in surface:
 * /login, /organizer/login, /admin/login (and the other (auth) pages).
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2" aria-label="Ticket Booking home">
            {/* eslint-disable-next-line @next/next/no-img-element -- local SVG logo */}
            <img src="/images/logo.svg" alt="" className="h-9 w-auto" />
          </Link>
        </div>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        Prototype: payments are simulated and no real money is charged.
      </footer>
    </div>
  );
}
