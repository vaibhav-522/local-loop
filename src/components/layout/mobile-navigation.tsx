'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { CitySelector } from '@/components/layout/city-selector';
import { useSignOut } from '@/lib/auth-actions';
import type { HeaderUser } from '@/components/layout/user-menu';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/events', label: 'All events' },
  { href: '/my-bookings', label: 'My bookings' },
];

/** MobileNavigation — accessible slide-over drawer for small screens. */
export function MobileNavigation({ user, cityValue }: { user: HeaderUser | null; cityValue: string }) {
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();

  const links = [
    ...LINKS,
    ...(user
      ? [
          { href: '/profile', label: 'Profile' },
          ...(user.role !== 'CUSTOMER'
            ? [{ href: user.role === 'ADMIN' ? '/admin' : '/organizer', label: 'Dashboard' }]
            : []),
        ]
      : [
          { href: '/login', label: 'Log in' },
          { href: '/register', label: 'Sign up' },
        ]),
  ];

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-10 items-center justify-center rounded-md hover:bg-muted"
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>

      {open ? (
        <>
          <div
            className="fixed inset-0 top-16 z-30 bg-black/40"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <nav
            aria-label="Mobile"
            className="fixed inset-x-0 top-16 z-40 max-h-[calc(100vh-4rem)] overflow-y-auto border-b bg-card p-4 shadow-lg"
          >
            <div className="mb-4 md:hidden">
              <CitySelector value={cityValue} />
            </div>
            <ul className="space-y-1">
              {links.map((l) => (
                <li key={l.href + l.label}>
                  <Link
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-2.5 text-base font-medium hover:bg-muted"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className="mt-3 w-full rounded-md px-3 py-2.5 text-left text-base font-medium text-destructive hover:bg-destructive/10"
              >
                Log out
              </button>
            ) : null}
          </nav>
        </>
      ) : null}
    </div>
  );
}
