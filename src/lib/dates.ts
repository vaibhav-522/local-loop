/**
 * Date/time helpers. All events carry an IANA timezone string;
 * display formatting happens in the event's own timezone.
 * Uses the built-in Intl API — no extra dependencies.
 */

const FALLBACK_TZ = 'Asia/Kolkata';

function formatter(
  timezone: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: timezone });
  } catch {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: FALLBACK_TZ });
  }
}

/** "12 Aug 2026, 6:30 pm" in the event's timezone. */
export function formatEventDateTime(
  date: Date | string,
  timezone: string = FALLBACK_TZ,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatter(timezone, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

/** "12 Aug 2026" */
export function formatEventDate(
  date: Date | string,
  timezone: string = FALLBACK_TZ,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatter(timezone, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/** "6:30 pm" */
export function formatEventTime(
  date: Date | string,
  timezone: string = FALLBACK_TZ,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatter(timezone, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

/** Timezone label, e.g. "IST" derived from Asia/Kolkata. */
export function timezoneLabel(timezone: string = FALLBACK_TZ): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? timezone;
  } catch {
    return timezone;
  }
}

/** Date range for filter queries (UTC bounds). */
export function dateRangeToUtcBounds(
  from?: string,
  to?: string,
): { gte?: Date; lte?: Date } {
  const bounds: { gte?: Date; lte?: Date } = {};
  if (from) {
    const d = new Date(`${from}T00:00:00`);
    if (!Number.isNaN(d.getTime())) bounds.gte = d;
  }
  if (to) {
    const d = new Date(`${to}T23:59:59.999`);
    if (!Number.isNaN(d.getTime())) bounds.lte = d;
  }
  return bounds;
}
