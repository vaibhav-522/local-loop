import { beforeEach, describe, expect, it } from 'vitest';
import { rateLimit, resetRateLimits } from '@/lib/rate-limit';

describe('rateLimit', () => {
  beforeEach(() => resetRateLimits());

  it('allows up to max attempts inside the window', () => {
    for (let i = 0; i < 3; i++) {
      expect(rateLimit('login:user@example.com', 3, 60_000).ok).toBe(true);
    }
    const blocked = rateLimit('login:user@example.com', 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('tracks keys independently', () => {
    expect(rateLimit('login:a@b.c', 1, 60_000).ok).toBe(true);
    expect(rateLimit('login:a@b.c', 1, 60_000).ok).toBe(false);
    expect(rateLimit('login:x@y.z', 1, 60_000).ok).toBe(true);
  });

  it('reports remaining attempts', () => {
    expect(rateLimit('k', 5, 60_000).remaining).toBe(4);
    expect(rateLimit('k', 5, 60_000).remaining).toBe(3);
  });
});
