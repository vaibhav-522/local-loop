'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveCategoryAction } from '@/modules/admin/actions';

interface Initial {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

export function CategoryForm({ initial }: { initial?: Initial }) {
  const router = useRouter();
  const isEdit = !!initial?.id;
  const [open, setOpen] = useState(!isEdit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    slug: initial?.slug ?? '',
    description: initial?.description ?? '',
    imageUrl: initial?.imageUrl ?? '',
    isActive: initial?.isActive ?? true,
  });

  function set(k: keyof typeof form, v: string | boolean) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await saveCategoryAction({
        ...(isEdit ? { id: initial!.id } : {}),
        ...form,
      });
      if (!r.ok) {
        setError(r.error ?? 'Could not save category.');
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError('Could not save category. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Edit</Button>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs font-medium">Name</label>
        <Input className="h-9" value={form.name} onChange={(e) => set('name', e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium">Slug</label>
        <Input className="h-9" value={form.slug} onChange={(e) => set('slug', e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium">Description</label>
        <Input className="h-9" value={form.description} onChange={(e) => set('description', e.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} />
        Active
      </label>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {isEdit ? 'Save' : 'Add category'}
        </Button>
        {isEdit ? <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button> : null}
      </div>
    </form>
  );
}
