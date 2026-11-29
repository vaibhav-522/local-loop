import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import type { Role, SessionUser } from '@/lib/permissions';

/**
 * Page-level auth guard. Next.js renders layouts and pages CONCURRENTLY — a
 * redirect in a layout does NOT prevent the page component from rendering, so
 * protected pages must guard themselves before touching any data. Otherwise
 * the page's RSC payload (including data) is streamed to unauthorized clients.
 */
export async function requirePageUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  }
  return user;
}

/** Require one of `roles`; ADMIN always passes (mirrors requireRole). */
export async function requirePageRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requirePageUser();
  if (user.role !== 'ADMIN' && !roles.includes(user.role)) {
    redirect('/');
  }
  return user;
}

/** Require an actual ADMIN (not merely a role that passes requireRole). */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await requirePageUser();
  if (user.role !== 'ADMIN') redirect('/');
  return user;
}
