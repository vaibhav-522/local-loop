import { describe, expect, it } from 'vitest';
import {
  dateRangeToUtcBounds,
  isValidTimeZone,
  zonedDateTimeToUtc,
} from '@/lib/dates';

/**
 * Wall-clock → UTC conversion for event/ticket windows. The values come from
 * datetime-local inputs (zone-less), so they MUST be read in the event's own
 * timezone — never the server's — and must resolve correctly across DST.
 */
describe('zonedDateTimeToUtc', () => {
  it('interprets wall-clock values in the event timezone (IST = UTC+5:30)', () => {
    expect(zonedDateTimeToUtc('2026-12-15T09:30', 'Asia/Kolkata').toISOString()).toBe(
      '2026-12-15T04:00:00.000Z',
    );
    expect(zonedDateTimeToUtc('2026-12-15T09:30:45', 'Asia/Kolkata').toISOString()).toBe(
      '2026-12-15T04:00:45.000Z',
    );
  });

  it('does not use the server-local zone', () => {
    const converted = zonedDateTimeToUtc('2026-06-01T12:00', 'Asia/Kolkata');
    // If this were read in any European/US server zone the hour would differ;
    // IST is a fixed +05:30 with no DST.
    expect(converted.toISOString()).toBe('2026-06-01T06:30:00.000Z');
  });

  it('applies the offset that governs the RESULT across a DST change', () => {
    // US Eastern springs forward on 2026-03-08 at 02:00 local (07:00Z).
    // A single-pass conversion (offset taken at wall-clock-as-UTC) lands on
    // the wrong side of the transition and is off by an hour.
    expect(zonedDateTimeToUtc('2026-03-08T01:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T06:30:00.000Z', // EST, UTC-5
    );
    expect(zonedDateTimeToUtc('2026-03-08T03:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T07:30:00.000Z', // EDT, UTC-4
    );
    // Standard-time and daylight-time instants away from the transition.
    expect(zonedDateTimeToUtc('2026-01-15T12:00', 'America/New_York').toISOString()).toBe(
      '2026-01-15T17:00:00.000Z',
    );
    expect(zonedDateTimeToUtc('2026-07-15T12:00', 'America/New_York').toISOString()).toBe(
      '2026-07-15T16:00:00.000Z',
    );
  });

  it('takes already-an ISO instant as-is (no reinterpretation)', () => {
    expect(zonedDateTimeToUtc('2026-06-01T12:00:00.000Z', 'Asia/Kolkata').toISOString()).toBe(
      '2026-06-01T12:00:00.000Z',
    );
    expect(zonedDateTimeToUtc('2026-06-01T12:00:00+05:30', 'America/New_York').toISOString()).toBe(
      '2026-06-01T06:30:00.000Z',
    );
  });

  it('survives a bogus timezone instead of throwing a RangeError', () => {
    expect(() => zonedDateTimeToUtc('2026-06-01T12:00', 'Not/AZone')).not.toThrow();
  });
});

describe('isValidTimeZone', () => {
  it('accepts real IANA zones', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
  });

  it('rejects garbage', () => {
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('<script>alert(1)</script>')).toBe(false);
  });
});

describe('dateRangeToUtcBounds', () => {
  it('spans the whole end day in UTC', () => {
    const b = dateRangeToUtcBounds('2026-01-01', '2026-01-31');
    expect(b.gte?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(b.lte?.toISOString()).toBe('2026-01-31T23:59:59.999Z');
  });

  it('drops unparseable values instead of feeding Invalid Date to a query', () => {
    const b = dateRangeToUtcBounds('nonsense', '2026-01-31');
    expect(b.gte).toBeUndefined();
    expect(b.lte?.getTime()).not.toBeNaN();
  });
});
