import { createHmac, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { env } from '@/lib/env';

const GUEST_COOKIE = 'll_rl_guest';

async function guestKey(): Promise<string> {
  const c = await cookies();
  const raw = c.get(GUEST_COOKIE)?.value;
  const parts = (raw ?? '').split('.');
  const id = parts[0];
  const sig = parts[1];
  const expected = id ? createHmac('sha256', env.AUTH_SECRET).update(id).digest('hex') : '';
  if (id && sig && sig === expected) return `guest:${id}`;
  const fresh = randomBytes(16).toString('hex');
  const sig2 = createHmac('sha256', env.AUTH_SECRET).update(fresh).digest('hex');
  c.set(GUEST_COOKIE, `${fresh}.${sig2}`, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
  });
  return `guest:${fresh}`;
}

/**
 * Best-effort rate-limit key, used ONLY for anonymous booking attempts
 * (a signed-in user is bucketed by their own user id inside the booking action).
 *
 * Behind a trusted proxy the key is the rightmost `x-forwarded-for` hop (the
 * one the closest trusted proxy appended) or the proxy's own headers
 * (`x-real-ip` / `cf-connecting-ip` / `x-vercel-forwarded-for`).
 * Without a trusted proxy we bucket per signed guest cookie so visitors are
 * not lumped into one shared bucket.
 *
 * This must never throw: a rate limiter should never be able to break the
 * request it is protecting.
 */
export async function clientIp(): Promise<string> {
  const flag = (env.TRUSTED_PROXY ?? '').trim().toLowerCase();
  const trustProxy = flag === 'true' || flag === '1';
  if (trustProxy) {
    try {
      const h = await headers();
      const forwarded = h.get('x-forwarded-for');
      const hops = forwarded
        ? forwarded.split(',').map((hop) => hop.trim()).filter((hop) => hop.length > 0)
        : [];
      const fromForwarded = hops.length > 0 ? hops[hops.length - 1] : null;
      const candidate =
        fromForwarded ?? h.get('x-real-ip') ?? h.get('cf-connecting-ip') ?? h.get('x-vercel-forwarded-for') ?? null;
      if (candidate && candidate.length > 0) return candidate;
    } catch {
      // Fall through to the per-guest bucket.
    }
  }
  return guestKey();
}
