'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { updateSettingAction } from '@/modules/admin/actions';

export function SettingsForm({
  initial,
}: {
  initial: { key: string; value: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(initial.map((s) => [s.key, s.value])),
  );

  async function save(key: string) {
    setBusy(key);
    setError(null);
    setSaved(null);
    try {
      const raw = values[key] ?? '';
      // Numeric keys are stored as JSON numbers; others as JSON strings.
      const numeric = /Minor|Percent|Hours|Minutes/.test(key);
      const value = numeric ? Number(raw) : raw;
      if (numeric && !Number.isFinite(value as number)) {
        setError(`${key} must be a number.`);
        return;
      }
      const r = await updateSettingAction(key, value);
      if (!r.ok) {
        setError(r.error ?? 'Could not save setting.');
        return;
      }
      setSaved(key);
      router.refresh();
    } catch {
      setError('Could not save setting. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div> : null}
      {initial.map((s) => (
        <div key={s.key} className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor={`setting-${s.key}`}>{s.key}</Label>
            <Input
              id={`setting-${s.key}`}
              value={values[s.key] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))}
            />
          </div>
          <Button type="button" onClick={() => save(s.key)} disabled={busy === s.key}>
            {busy === s.key ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Save
          </Button>
          {saved === s.key ? <span role="status" className="text-xs text-success">Saved</span> : null}
        </div>
      ))}
    </div>
  );
}
