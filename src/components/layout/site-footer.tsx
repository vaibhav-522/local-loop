import Link from 'next/link';

const COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Discover',
    links: [
      { href: '/events', label: 'All events' },
      { href: '/events?sort=soonest', label: 'Happening soon' },
      { href: '/events?price=free', label: 'Free events' },
      { href: '/categories', label: 'Categories' },
      { href: '/cities', label: 'Cities' },
    ],
  },
  {
    title: 'For organizers',
    links: [
      { href: '/register', label: 'Become an organizer' },
      { href: '/organizer', label: 'Organizer dashboard' },
      { href: '/about', label: 'How it works' },
    ],
  },
  {
    title: 'Support',
    links: [
      { href: '/about', label: 'Help centre' },
      { href: '/about', label: 'Contact us' },
      { href: '/about', label: 'Cancellation policy' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/about', label: 'Terms of service' },
      { href: '/about', label: 'Privacy policy' },
      { href: '/about', label: 'Refund policy' },
    ],
  },
];

/** SiteFooter — support, legal and contact links. */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-5">
          <div className="col-span-2 md:col-span-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- local SVG logo */}
            <img src="/images/logo.svg" alt="LocalLoop" className="h-8 w-auto" />
            <p className="mt-3 text-sm text-muted-foreground">
              Discover local events and book tickets — a prototype platform. Payments are
              simulated.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h3 className="mb-3 text-sm font-semibold">{col.title}</h3>
              <ul className="space-y-2">
                {col.links.map((l) => (
                  <li key={l.label + l.href}>
                    <Link
                      href={l.href}
                      className="text-sm text-muted-foreground hover:text-foreground"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} LocalLoop (temporary brand). All rights reserved.</p>
          <p>
            Prototype notice: no real payments are processed and no real money is charged.
          </p>
        </div>
      </div>
    </footer>
  );
}
