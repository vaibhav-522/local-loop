import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth/auth-shell';
import { RoleLogin } from '@/components/auth/role-login-form';

export const metadata: Metadata = {
  title: 'Admin sign in',
  description: 'Admin entrance — moderate events, users and platform settings.',
};

/**
 * Admin entrance — /admin/login. Administrator accounts only.
 *
 * Deliberately OUTSIDE the (dashboard) route group: the admin layout
 * redirects signed-out visitors, which would bounce this page to /login.
 * Role gating here is UX only — the admin layout re-checks the role
 * server-side on every request (ADMIN is above every other role).
 */
export default function AdminLoginPage() {
  return (
    <AuthShell>
      <RoleLogin audience="ADMIN" />
    </AuthShell>
  );
}
