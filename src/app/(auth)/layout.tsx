import { AuthShell } from '@/components/auth/auth-shell';

/** Minimal centred shell for /login, /register, /forgot-password. */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthShell>{children}</AuthShell>;
}
