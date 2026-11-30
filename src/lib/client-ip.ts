import { headers } from 'next/headers';

/**
 * Best-effort client IP, used ONLY for rate-limit bucketing of anonymous
 * requests (a signed-in user is bucketed by their own user id).
 *
 * The app is meant to run behind a reverse proxy, so `x-forwarded-for` is
 * checked first (first hop = real client). This must never throw: a rate
 * limiter should never be able to break the request it is protecting.
 */
export async function clientIp(): Promise<string> {
  try {
    const h = await headers();
    const forwarded = h.get('x-forwarded-for');
    const candidate =
      forwarded?.split(',')[0]?.trim() ||
      h.get('x-real-ip') ||
      h.get('cf-connecting-ip') ||
      h.get('x-vercel-forwarded-for');
    return candidate && candidate.length > 0 ? candidate : 'unknown';
  } catch {
    return 'unknown';
  }
}
