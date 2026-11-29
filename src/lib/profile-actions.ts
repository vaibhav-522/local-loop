'use server';

import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { profileUpdateSchema } from '@/schemas/auth';

export interface UpdateProfileResult {
  ok: boolean;
  error?: string;
}

/** Update the current user's mutable profile fields (name + phone). */
export async function updateProfileAction(input: {
  name: string;
  phone: string;
}): Promise<UpdateProfileResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'You must be signed in.' };

  const parsed = profileUpdateSchema.safeParse({
    name: input.name,
    phone: input.phone ?? '',
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid profile.' };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone || null,
    },
  });

  return { ok: true };
}
