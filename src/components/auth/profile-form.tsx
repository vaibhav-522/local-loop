'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { updateProfileAction } from '@/lib/profile-actions';
import { profileUpdateSchema } from '@/schemas/auth';
import type { z } from 'zod';

type ProfileValues = z.infer<typeof profileUpdateSchema>;

export function ProfileForm({
  defaultName,
  defaultEmail,
  defaultPhone,
  role,
}: {
  defaultName: string;
  defaultEmail: string;
  defaultPhone: string;
  role: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: { name: defaultName, phone: defaultPhone },
  });

  async function onSubmit(values: ProfileValues) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = await updateProfileAction({
        name: values.name,
        phone: values.phone,
      });
      if (!result.ok) {
        setError(result.error ?? 'Could not update your profile.');
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError('Could not update your profile. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Profile details</CardTitle>
            <CardDescription>Update the name and phone on your account.</CardDescription>
          </div>
          <Badge variant="secondary">{role}</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {error ? (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}
          {saved ? (
            <div role="status" className="rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm">
              Profile saved.
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={defaultEmail} disabled readOnly />
            <p className="text-xs text-muted-foreground">Email cannot be changed here.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register('name')} />
            {errors.name ? (
              <p role="alert" className="text-xs font-medium text-destructive">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register('phone')} />
            {errors.phone ? (
              <p role="alert" className="text-xs font-medium text-destructive">{errors.phone.message}</p>
            ) : null}
          </div>

          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Save changes
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
