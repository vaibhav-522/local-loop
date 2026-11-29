'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateUserAdminAction } from '@/modules/admin/actions';

export function UserAdminForm({
  userId,
  role,
  isActive,
}: {
  userId: string;
  role: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nextRole, setNextRole] = useState(role);
  const [nextActive, setNextActive] = useState(isActive);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await updateUserAdminAction(userId, {
        role: nextRole,
        isActive: nextActive,
        reason,
      });
      if (!r.ok) {
        setError(r.error ?? 'Update failed.');
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError('Update failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Edit</Button>;
  }

  return (
    <form onSubmit={onSubmit} className="w-56 space-y-2">
      <select
        className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs"
        value={nextRole}
        onChange={(e) => setNextRole(e.target.value)}
      >
        {['CUSTOMER', 'ORGANIZER', 'ADMIN'].map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={nextActive} onChange={(e) => setNextActive(e.target.checked)} />
        Active
      </label>
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Audit reason"
        className="h-8 text-xs"
        required
      />
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-1">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}Save
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
