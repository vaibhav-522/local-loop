/**
 * Server-side authorization helpers.
 * Every protected mutation must call one of these — hiding UI is not authorization.
 */

export const ROLES = ['CUSTOMER', 'ORGANIZER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export interface SessionUser {
  id: string;
  role: Role;
  /** Display name for the header account menu (optional — guards don't need it). */
  name?: string | null;
}

export class AuthorizationError extends Error {
  readonly status = 403;
  constructor(message = 'You do not have permission to perform this action.') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

/** Require any authenticated user. */
export function requireUser(user: SessionUser | null | undefined): SessionUser {
  if (!user) throw new AuthorizationError('You must be signed in.');
  return user;
}

/** Require a specific role (ADMIN satisfies everything). */
export function requireRole(
  user: SessionUser | null | undefined,
  ...roles: Role[]
): SessionUser {
  const current = requireUser(user);
  if (current.role === 'ADMIN') return current;
  if (!roles.includes(current.role)) {
    throw new AuthorizationError();
  }
  return current;
}

/** Require the organizer who owns a resource, or an admin. */
export function requireOwner(
  user: SessionUser | null | undefined,
  ownerId: string,
): SessionUser {
  const current = requireRole(user, 'ORGANIZER');
  if (current.role !== 'ADMIN' && current.id !== ownerId) {
    throw new AuthorizationError(
      'You can only modify resources you own.',
    );
  }
  return current;
}
