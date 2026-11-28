import { describe, expect, it } from 'vitest';
import { formatMinor, minorToMajor, parseMajorToMinor } from '@/lib/money';

describe('formatMinor', () => {
  it('formats integer paise with the ₹ symbol', () => {
    expect(formatMinor(150000)).toBe('₹1,500.00');
    expect(formatMinor(0)).toBe('₹0.00');
    expect(formatMinor(499)).toBe('₹4.99');
  });

  it('formats negative amounts', () => {
    expect(formatMinor(-2500)).toBe('-₹25.00');
  });

  it('rejects non-integer amounts (no floats for money)', () => {
    expect(() => formatMinor(10.5)).toThrow();
  });
});

describe('parseMajorToMinor', () => {
  it('parses plain and comma-separated amounts', () => {
    expect(parseMajorToMinor('199')).toBe(19900);
    expect(parseMajorToMinor('1,499.50')).toBe(149950);
    expect(parseMajorToMinor('0.99')).toBe(99);
  });

  it('rejects invalid input', () => {
    expect(parseMajorToMinor('abc')).toBeNull();
    expect(parseMajorToMinor('12.345')).toBeNull();
    expect(parseMajorToMinor('-5')).toBeNull();
    expect(parseMajorToMinor('')).toBeNull();
  });
});

describe('minorToMajor', () => {
  it('round-trips through parse', () => {
    expect(minorToMajor(parseMajorToMinor('250.75')!)).toBe(250.75);
  });
});
