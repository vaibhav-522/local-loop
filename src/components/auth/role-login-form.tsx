'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { loginSchema, type LoginValues } from '@/schemas/auth';

/**
 * Which entrance the visitor is at. Each entrance is a separate page
 * (/login, /organizer/login, /admin/login) with its own branding, but all
 * three share the same credential store — there is exactly ONE account system.
 *
 * SECURITY NOTE: the role gate below is a UX guard (it stops a customer from
 * accidentally landing in the wrong dashboard and explains where to go).
 * Authorization itself is enforced server-side by the dashboard layout and
 * page guards (src/lib/page-guards.ts) on every request — see spec §12.
 */
export type LoginAudience = 'CUSTOMER' | 'ORGANIZER' | 'ADMIN';

const AUDIENCES: Record<
  LoginAudience,
  {
    /** Roles this entrance accepts. ADMIN satisfies every entrance. */
    allows: readonly ('CUSTOMER' | 'ORGANIZER' | 'ADMIN')[];
    defaultNext: string;
    badge: string;
    title: string;
    description: string;
    demoAccount: string;
    mismatch: string;
  }
> = {
  CUSTOMER: {
    allows: ['CUSTOMER', 'ORGANIZER', 'ADMIN'],
    defaultNext: '/',
    badge: 'Customer entrance',
    title: 'Sign in',
    description: 'Welcome back — sign in to book tickets and manage your events.',
    demoAccount: 'customer1@localloop.test',
    mismatch: '',
  },
  ORGANIZER: {
    allows: ['ORGANIZER', 'ADMIN'],
    defaultNext: '/organizer',
    badge: 'Organizer entrance',
    title: 'Organizer sign in',
    description: 'Welcome back — manage your events, bookings and door check-in.',
    demoAccount: 'organizer@localloop.test',
    mismatch:
      'That account is not an organizer. Sign in with an organizer account, or use the customer entrance.',
  },
  ADMIN: {
    allows: ['ADMIN'],
    defaultNext: '/admin',
    badge: 'Admin entrance',
    title: 'Admin sign in',
    description: 'Welcome back — sign in to moderate events, users and platform settings.',
    demoAccount: 'admin@localloop.test',
    mismatch: 'Administrator accounts only. Use the customer or organizer entrance for other roles.',
  },
};

type Role = 'CUSTOMER' | 'ORGANIZER' | 'ADMIN';

function RoleLoginForm({ audience }: { audience: LoginAudience }) {
  const cfg = AUDIENCES[audience];
  const router = useRouter();
  const searchParams = useSearchParams();
  // Only allow same-app relative paths — never absolute URLs or protocol-relative
  // origins that could smuggle a callback onto another host. Browsers treat
  // "\" as "/" in URLs, so a `/\evil.com` style value is rejected too.
  const explicitNext = (() => {
    const v = searchParams.get('next');
    if (!v) return null;
    if (!v.startsWith('/') || v.startsWith('//') || v.includes('://')) return null;
    if (v.includes('\\') || v.includes('?') || v.includes('#')) return null;
    return v;
  })();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  /** Role from the sign-in response; falls back to a session read. */
  async function signedInRole(user: unknown): Promise<Role | null> {
    const fromUser = (user as { role?: string } | null | undefined)?.role;
    if (fromUser === 'CUSTOMER' || fromUser === 'ORGANIZER' || fromUser === 'ADMIN') {
      return fromUser;
    }
    const { data } = await authClient.getSession();
    const fromSession = (data?.user as { role?: string } | null | undefined)?.role;
    if (fromSession === 'CUSTOMER' || fromSession === 'ORGANIZER' || fromSession === 'ADMIN') {
      return fromSession;
    }
    return null;
  }

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    setSubmitting(true);
    try {
      const { data, error } = await authClient.signIn.email({
        email: values.email,
        password: values.password,
        // Deliberately NO callbackURL: better-auth would answer with
        // { redirect: true, url: callbackURL } and its client redirectPlugin
        // would then do a hard `window.location.href = callbackURL`, racing —
        // and aborting — the role-based router.push below (it once cancelled
        // the sign-out of a rejected entrance mid-flight). This form owns
        // navigation; an explicit ?next= is honoured via `dest`.
      });
      if (error) {
        setServerError(error.message ?? 'Invalid email or password.');
        return;
      }

      const role = await signedInRole(data?.user);
      if (!role || !cfg.allows.includes(role)) {
        // Undo the session we just opened — a failed entrance must not leave
        // the visitor signed in behind an error message.
        await authClient.signOut().catch(() => undefined);
        setServerError(cfg.mismatch || 'Invalid email or password.');
        return;
      }

      // An explicit ?next= wins (it comes from a guard bounce); otherwise each
      // audience lands on its own dashboard — and the customer entrance routes
      // by role, so admins and organizers always reach their own surface.
      const dest =
        explicitNext ?? (audience === 'CUSTOMER' && role !== 'CUSTOMER'
          ? role === 'ADMIN'
            ? '/admin'
            : '/organizer'
          : cfg.defaultNext);
      router.push(dest);
      router.refresh();
    } catch {
      setServerError('Something went wrong signing you in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <span className="mb-1 w-fit rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
          {cfg.badge}
        </span>
        <CardTitle>{cfg.title}</CardTitle>
        <CardDescription>{cfg.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
            {errors.email ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              {...register('password')}
            />
            {errors.password ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="mt-3 rounded-md bg-muted px-3 py-2 text-center text-xs text-muted-foreground">
          Demo account: <span className="font-mono">{cfg.demoAccount}</span> ·{' '}
          <span className="font-mono">Password123!</span>
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-center text-sm text-muted-foreground">
          {audience !== 'CUSTOMER' ? (
            <Link href="/login" className="font-medium text-brand-600 hover:underline">
              Customer entrance
            </Link>
          ) : (
            <>
              <Link href="/register" className="font-medium text-brand-600 hover:underline">
                Sign up
              </Link>
              <Link
                href="/organizer/login"
                className="font-medium text-brand-600 hover:underline"
              >
                Organizer?
              </Link>
              <Link href="/admin/login" className="font-medium text-brand-600 hover:underline">
                Admin?
              </Link>
            </>
          )}
          {audience === 'CUSTOMER' ? null : audience === 'ORGANIZER' ? (
            <Link href="/admin/login" className="font-medium text-brand-600 hover:underline">
              Admin entrance
            </Link>
          ) : (
            <Link href="/organizer/login" className="font-medium text-brand-600 hover:underline">
              Organizer entrance
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Suspense wrapper — useSearchParams requires it during static rendering. */
export function RoleLogin({ audience }: { audience: LoginAudience }) {
  return (
    <Suspense>
      <RoleLoginForm audience={audience} />
    </Suspense>
  );
}
