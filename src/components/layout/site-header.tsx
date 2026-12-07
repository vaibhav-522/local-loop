import Link from 'next/link';
import { Search } from 'lucide-react';
import { cookies } from 'next/headers';
import { CitySelector } from '@/components/layout/city-selector';
import { MobileNavigation } from '@/components/layout/mobile-navigation';
import { UserMenu } from '@/components/layout/user-menu';
import { Button } from '@/components/ui/button';
import { getSessionUser } from '@/lib/auth';

/** SiteHeader — logo, city selector, search, account menu, main nav. */
export async function SiteHeader() {
  const user = await getSessionUser();
  const jar = await cookies();
  const cityCookie = jar.get('ll_city')?.value;
  const cityValue = cityCookie ? decodeURIComponent(cityCookie) : 'All cities';

  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label="Ticket Booking home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- local SVG logo */}
          <img src="/images/logo.svg" alt="" className="h-9 w-auto" />
        </Link>

        <div className="hidden md:block">
          <CitySelector value={cityValue} />
        </div>

        <form action="/search" method="get" role="search" className="min-w-0 flex-1">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              name="q"
              placeholder="Search events, venues, cities…"
              aria-label="Search events"
              className="h-10 w-full rounded-full border bg-muted/60 pl-9 pr-4 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            />
          </div>
        </form>

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          <Button variant="ghost" asChild>
            <Link href="/events">All events</Link>
          </Button>
          {user ? (
            <Button variant="ghost" asChild>
              <Link href="/my-bookings">My bookings</Link>
            </Button>
          ) : null}
          {user?.role === 'ORGANIZER' || user?.role === 'ADMIN' ? (
            <Button variant="ghost" asChild>
              <Link href="/organizer">Organizer</Link>
            </Button>
          ) : null}
          {user?.role === 'ADMIN' ? (
            <Button variant="ghost" asChild>
              <Link href="/admin">Admin</Link>
            </Button>
          ) : null}
        </nav>

        <UserMenu user={user} />
        <MobileNavigation user={user} cityValue={cityValue} />
      </div>
    </header>
  );
}
