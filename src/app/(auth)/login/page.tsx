import type { Metadata } from 'next';
import { RoleLogin } from '@/components/auth/role-login-form';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to Ticket Booking to book tickets and manage your events.',
};

/**
 * Customer (general) entrance — /login.
 * Accepts any role and routes by it: customers to the public app,
 * organizers to /organizer, admins to /admin.
 */
export default function LoginPage() {
  return <RoleLogin audience="CUSTOMER" />;
}
