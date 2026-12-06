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

/** UTC offset (ms) of `timeZone` at the given instant. */
function zonedOffsetMs(timeZone: string, at: Date): number {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
      dtf.formatToParts(at).find((p) => p.type === type)?.value ?? '0';
    const asUTC = Date.UTC(
      Number(part('year')),
      Number(part('month')) - 1,
      Number(part('day')),
      Number(part('hour')) % 24,
      Number(part('minute')),
      Number(part('second')),
    );
    // The wall-clock fields read from the zone, interpreted as UTC, differ from
    // the instant by exactly the zone offset — that difference IS the offset.
    return asUTC - at.getTime();
  } catch {
    // Invalid zone id: treat as UTC here; inputs are validated upstream
    // (isValidTimeZone) so this is a last-resort guard, never a 500.
    return 0;
  }
}

/** Whether `timeZone` is a valid IANA zone this runtime can format against. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Interpret a datetime-local string ("YYYY-MM-DDTHH:mm" / with optional
 * seconds) as wall-clock time in `timeZone` and return the matching UTC instant.
 *
 * This is what event/ticket sales windows need: a form value is zone-less, so
 * without this it would silently be read in the server's local timezone.
 *
 * The offset is resolved in TWO passes (once at the wall-clock-as-UTC guess,
 * once at the candidate instant) so a zone that crosses a DST transition
 * between the two uses the offset that actually applies to the result.
 */
export function zonedDateTimeToUtc(dateStr: string, timeZone: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    dateStr.trim(),
  );
  // Already-an ISO instant (e.g. "…Z") or any other parseable form: take it
  // as an exact instant rather than reinterpreting it.
  if (!m) return new Date(dateStr);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] ?? '0');
  const wallAsUTC = Date.UTC(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(wallAsUTC)) return new Date(dateStr);

  const offset1 = zonedOffsetMs(timeZone, new Date(wallAsUTC));
  let result = wallAsUTC - offset1;
  const offset2 = zonedOffsetMs(timeZone, new Date(result));
  if (offset2 !== offset1) {
    // The first guess landed on the other side of a DST change — re-resolve
    // with the offset that actually applies to the candidate instant.
    result = wallAsUTC - offset2;
  }
  return new Date(result);
}

/** Date range for filter queries (UTC bounds, inclusive of the end day). */
export function dateRangeToUtcBounds(
  from?: string,
  to?: string,
): { gte?: Date; lte?: Date } {
  const bounds: { gte?: Date; lte?: Date } = {};
  if (from) {
    const d = new Date(`${from}T00:00:00.000Z`);
    if (!Number.isNaN(d.getTime())) bounds.gte = d;
  }
  if (to) {
    const d = new Date(`${to}T23:59:59.999Z`);
    if (!Number.isNaN(d.getTime())) bounds.lte = d;
  }
  return bounds;
}
