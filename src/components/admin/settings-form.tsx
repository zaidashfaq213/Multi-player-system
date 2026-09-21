'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api';

export function SettingsForm({
  initial,
}: {
  initial: { rosterCapacity: number; minRosterToStart: number; platformFeePercent: number };
}) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await api('/admin/settings', { method: 'PATCH', body: form });
      toast.success('Settings saved. New competitions use these defaults.');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card max-w-xl space-y-4 p-6">
      <Field
        label="Roster capacity (seats per club)"
        htmlFor="cap"
        hint="R03.3 — default for new competitions; each competition can override."
      >
        <Input
          id="cap"
          type="number"
          min={1}
          max={100}
          value={form.rosterCapacity}
          onChange={(e) => setForm({ ...form, rosterCapacity: Number(e.target.value) })}
        />
      </Field>
      <Field
        label="Minimum roster to start"
        htmlFor="min"
        hint="R04.1 — clubs below this need explicit permission at activation."
      >
        <Input
          id="min"
          type="number"
          min={1}
          max={100}
          value={form.minRosterToStart}
          onChange={(e) => setForm({ ...form, minRosterToStart: Number(e.target.value) })}
        />
      </Field>
      <Field
        label="Default platform fee (%)"
        htmlFor="fee"
        hint="R05.3 — disclosed to players before entry."
      >
        <Input
          id="fee"
          type="number"
          min={0}
          max={100}
          step={0.5}
          value={form.platformFeePercent}
          onChange={(e) => setForm({ ...form, platformFeePercent: Number(e.target.value) })}
        />
      </Field>
      <Button onClick={save} loading={busy}>
        Save settings
      </Button>
    </div>
  );
}
