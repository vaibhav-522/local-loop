import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth/auth-shell';
import { RoleLogin } from '@/components/auth/role-login-form';

export const metadata: Metadata = {
  title: 'Organizer sign in',
  description: 'Organizer entrance — manage your events, bookings and check-in.',
};

/**
 * Organizer entrance — /organizer/login.
 *
 * Deliberately OUTSIDE the (dashboard) route group: the organizer layout
 * redirects signed-out visitors, which would bounce this page to /login.
 * Role gating here is UX only — the dashboard layout re-checks the role
 * server-side on every request.
 */
export default function OrganizerLoginPage() {
  return (
    <AuthShell>
      <RoleLogin audience="ORGANIZER" />
    </AuthShell>
  );
}
