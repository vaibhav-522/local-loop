import { headers } from 'next/headers';
import { env } from '@/lib/env';

/**
 * Best-effort client IP, used ONLY for rate-limit bucketing of anonymous
 * requests (a signed-in user is bucketed by their own user id).
 *
 * The app is meant to run behind a reverse proxy, but trusting the first
 * `x-forwarded-for` hop unconditionally lets a direct client rotate the header
 * to dodge the limit. Set `TRUSTED_PROXY=1` in the environment when running
 * behind a proxy that overwrites the header (nginx/caddy/Cloudflare/BigQuery…);
 * anything else buckets as a single shared `unknown` key.
 *
 * This must never throw: a rate limiter should never be able to break the
 * request it is protecting.
 */
export async function clientIp(): Promise<string> {
  const flag = (env.TRUSTED_PROXY ?? '').trim().toLowerCase();
  const trustProxy = flag === 'true' || flag === '1';
  if (!trustProxy) return 'unknown';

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
