'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin } from 'lucide-react';

const CITIES = ['All cities', 'Pune', 'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai'];

/**
 * City selector — value comes from the server via cookie; changes persist the
 * cookie and refresh server components. Owns its state from the initial value.
 */
export function CitySelector({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const router = useRouter();
  const [city, setCity] = useState(value);

  function choose(next: string) {
    setCity(next);
    const v = next === 'All cities' ? '' : next;
    document.cookie = `ll_city=${encodeURIComponent(v)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    // Refresh so server components re-read the cookie.
    router.refresh();
  }

  return (
    <label className={className}>
      <span className="sr-only">Select your city</span>
      <span className="relative inline-flex items-center">
        <MapPin
          className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
          aria-hidden
        />
        <select
          value={city}
          onChange={(e) => choose(e.target.value)}
          className="h-10 cursor-pointer appearance-none rounded-full border bg-card py-0 pl-9 pr-8 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 text-muted-foreground"
        >
          ▾
        </span>
      </span>
    </label>
  );
}
