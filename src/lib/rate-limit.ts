/**
 * In-memory sliding-window rate limiter for sensitive endpoints
 * (login, register, checkout). Suitable for a single-process dev/prototype
 * server; documented in README as a limitation for multi-instance deploys.
 */

interface Bucket {
  hits: number[];
}

const store = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(windowMs: number, now: number): void {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of store) {
    bucket.hits = bucket.hits.filter((t) => t + windowMs > now);
    if (bucket.hits.length === 0) store.delete(key);
  }
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Record an attempt for `key`. Returns ok=false once `max` attempts
 * occur within `windowMs`.
 */
export function rateLimit(
  key: string,
  max: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  sweep(windowMs, now);

  let bucket = store.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    store.set(key, bucket);
  }
  bucket.hits = bucket.hits.filter((t) => t + windowMs > now);

  if (bucket.hits.length >= max) {
    const oldest = bucket.hits[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    return { ok: false, remaining: 0, retryAfterSeconds };
  }

  bucket.hits.push(now);
  return {
    ok: true,
    remaining: max - bucket.hits.length,
    retryAfterSeconds: 0,
  };
}

/** Test helper — clear all buckets. */
export function resetRateLimits(): void {
  store.clear();
  lastSweep = Date.now();
}
