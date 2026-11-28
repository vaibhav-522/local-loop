'use client';

import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

/** Client-side sign-out via better-auth + Next router. */
export function useSignOut() {
  const router = useRouter();
  return async function signOut(): Promise<void> {
    await authClient.signOut();
    router.push('/');
    router.refresh();
  };
}

export function useAuthRefresh() {
  const router = useRouter();
  return () => router.refresh();
}
