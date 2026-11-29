import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { headers } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { env } from '@/lib/env';
import type { Role, SessionUser } from '@/lib/permissions';

/**
 * better-auth instance (spec §13 — maintained auth library).
 * - credentials (email + password) with bcrypt-compatible hashes in Account.password
 * - signed HTTP-only session cookies, CSRF protection, rate limiting in production
 * - role exposed to the session via additionalFields; every server mutation
 *   still re-checks the role against the database (see requireRole helpers)
 */
export const auth = betterAuth({
  secret: env.AUTH_SECRET,
  baseURL: env.APP_URL,
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    // Simulated email delivery (no real mailer in this prototype).
    // In development the reset link is logged to the server console so the
    // flow can be exercised end-to-end; in production swap this for a real
    // transactional email provider (Resend, SES, Postmark, …).
    sendResetPassword: async ({ user, url }) => {
      if (env.NODE_ENV !== 'production') {
        console.info(
          `[auth] Password reset link for ${user.email}:\n  ${url}`,
        );
      }
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh daily
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5-minute signed cache, still validated server-side
    },
  },
  rateLimit: {
    // Production-only: the e2e suite signs in through the real form many times
    // from one IP within a minute, which trips better-auth's built-in sign-in
    // rules (and would make tests flaky). Production keeps full protection.
    enabled: env.NODE_ENV === 'production',
    window: 60,
    max: 20, // sensitive routes are additionally rate-limited in handlers
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "CUSTOMER",
        required: false,
      },
      isActive: {
        type: "boolean",
        defaultValue: true,
        required: false,
      },
      phone: {
        type: "string",
        required: false,
      },
    },
  },
  databaseHooks: {
      user: {
        update: {
          before: async (user) => {
            // Keep spec field emailVerifiedAt in sync with better-auth's boolean.
            const u = user as { emailVerified?: boolean; emailVerifiedAt?: Date | null };
            if (u.emailVerified === true && !u.emailVerifiedAt) {
              u.emailVerifiedAt = new Date();
            }
            return true;
          },
        },
      },
      account: {
        create: {
          after: async (account) => {
            // Mirror the credential hash onto User.passwordHash (spec field).
            if (account.providerId === 'credential' && account.password) {
              await prisma.user.update({
                where: { id: account.userId },
                data: { passwordHash: account.password },
              });
            }
          },
        },
        update: {
          after: async (account) => {
            if (account.providerId === 'credential' && account.password) {
              await prisma.user.update({
                where: { id: account.userId },
                data: { passwordHash: account.password },
              });
            }
          },
        },
      },
    },
  });

export type Auth = typeof auth;

/** Current session user as seen by better-auth (may be null). */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/**
 * Map the better-auth session to the flat SessionUser used by
 * lib/permissions guards. Reads role from the session first; callers
 * that mutate data should still confirm against the DB.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session?.user) return null;
  const role = (session.user as { role?: string }).role;
  return {
    id: session.user.id,
    role: (role === 'ORGANIZER' || role === 'ADMIN' ? role : 'CUSTOMER') as Role,
    name: session.user.name ?? null,
  };
}
