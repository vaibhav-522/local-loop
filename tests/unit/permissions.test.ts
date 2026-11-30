import { describe, expect, it } from 'vitest';
import {
  AuthorizationError,
  requireOwner,
  requireRole,
  requireUser,
} from '@/lib/permissions';

const customer = { id: 'u1', role: 'CUSTOMER' as const };
const organizer = { id: 'o1', role: 'ORGANIZER' as const };
const otherOrganizer = { id: 'o2', role: 'ORGANIZER' as const };
const admin = { id: 'a1', role: 'ADMIN' as const };

describe('requireUser', () => {
  it('throws without a session', () => {
    expect(() => requireUser(null)).toThrow(AuthorizationError);
    expect(() => requireUser(undefined)).toThrow(AuthorizationError);
  });
  it('returns the user when present', () => {
    expect(requireUser(customer)).toBe(customer);
  });
});

describe('requireRole', () => {
  it('allows matching roles', () => {
    expect(requireRole(organizer, 'ORGANIZER')).toBe(organizer);
    expect(requireRole(customer, 'CUSTOMER', 'ORGANIZER')).toBe(customer);
  });
  it('rejects mismatched roles', () => {
    expect(() => requireRole(customer, 'ORGANIZER')).toThrow(AuthorizationError);
    expect(() => requireRole(organizer, 'ADMIN')).toThrow(AuthorizationError);
  });
  it('ADMIN satisfies every role check', () => {
    expect(requireRole(admin, 'ORGANIZER')).toBe(admin);
    expect(requireRole(admin, 'CUSTOMER')).toBe(admin);
  });
});

describe('requireOwner', () => {
  it('lets an organizer act on their own resource', () => {
    expect(requireOwner(organizer, 'o1')).toBe(organizer);
  });
  it('denies another organizer’s resource (test H)', () => {
    expect(() => requireOwner(otherOrganizer, 'o1')).toThrow(AuthorizationError);
  });
  it('denies customers and allows admins to act on any resource', () => {
    expect(() => requireOwner(customer, 'u1')).toThrow(AuthorizationError);
    expect(requireOwner(admin, 'o1')).toBe(admin);
  });
  it('never lets a customer elevate via ownership', () => {
    expect(() => requireOwner(customer, 'customer-owned')).toThrow(AuthorizationError);
  });

  /**
   * Regression (organizer actions): a role-only check must NOT be expressed
   * as requireOwner(user, '') — comparing the caller's id against '' always
   * fails, so every organizer was rejected before reaching create/update.
   */
  it('requireRole (not requireOwner with an empty owner) gates role-only actions', () => {
    expect(requireRole(organizer, 'ORGANIZER')).toBe(organizer);
    expect(requireRole(admin, 'ORGANIZER')).toBe(admin);
    expect(() => requireOwner(organizer, '')).toThrow(AuthorizationError);
    expect(() => requireRole(customer, 'ORGANIZER')).toThrow(AuthorizationError);
  });
});
