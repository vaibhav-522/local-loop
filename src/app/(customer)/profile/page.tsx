import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ProfileForm } from '@/components/auth/profile-form';

export const metadata: Metadata = { title: 'My profile' };

export default async function ProfilePage() {
  const session = await getSessionUser();
  if (!session) redirect('/login?next=/profile');

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { name: true, email: true, phone: true, role: true },
  });
  if (!user) redirect('/login');

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">My profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your account details and see your role.
        </p>
      </div>

      <ProfileForm
        defaultName={user.name}
        defaultEmail={user.email}
        defaultPhone={user.phone ?? ''}
        role={user.role}
      />

      <div className="mt-6 flex flex-wrap gap-4 text-sm">
        <Link href="/my-bookings" className="font-medium text-brand-600 hover:underline">
          View my bookings →
        </Link>
        {user.role !== 'CUSTOMER' ? (
          <Link
            href={user.role === 'ADMIN' ? '/admin' : '/organizer'}
            className="font-medium text-brand-600 hover:underline"
          >
            Open dashboard →
          </Link>
        ) : null}
      </div>
    </div>
  );
}
