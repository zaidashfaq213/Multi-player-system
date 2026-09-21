'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Crest } from '@/components/ui/crest';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api';
import type { ClubListItem } from '@/shared/api';

/** R12.6 / R12.8 — capacity grid (green / amber / red) with per-club config and captain assignment. */
export function ClubsGrid({ clubs }: { clubs: ClubListItem[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<ClubListItem | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    badgeColor: '#E8A33C',
    captainId: '',
  });
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'available' | 'full'>('all');

  function open(c: ClubListItem) {
    setForm({
      name: c.name,
      description: c.description ?? '',
      badgeColor: c.badgeColor,
      captainId: c.captain?.id ?? '',
    });
    setEditing(c);
  }

  async function save() {
    if (!editing) return;
    setBusy(true);
    try {
      await api(`/admin/clubs/${editing.letter.toLowerCase()}`, {
        method: 'PATCH',
        body: {
          name: form.name,
          description: form.description || null,
          badgeColor: form.badgeColor,
          captainId: form.captainId || null,
        },
      });
      toast.success(`${editing.name} saved.`);
      setEditing(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }

  const visible = clubs.filter((c) =>
    filter === 'available'
      ? c.seatsFilled < c.seatCapacity
      : filter === 'full'
        ? c.seatsFilled >= c.seatCapacity
        : true,
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(['all', 'available', 'full'] as const).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? 'secondary' : 'ghost'}
            onClick={() => setFilter(f)}
          >
            {f[0]!.toUpperCase() + f.slice(1)}
          </Button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {visible.map((c) => {
          const pct = (c.seatsFilled / c.seatCapacity) * 100;
          const tone = pct >= 100 ? 'danger' : pct >= 80 ? 'accent' : 'success';
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => open(c)}
                className="card flex w-full flex-col items-center gap-2 p-4 text-center transition-colors hover:border-accent"
              >
                <Crest letter={c.letter} color={c.badgeColor} size="lg" />
                <p className="text-sm font-semibold">{c.name}</p>
                <p className="mono-num text-[12px] text-fg-muted">
                  {c.seatsFilled}/{c.seatCapacity}
                </p>
                <Badge tone={tone}>{pct >= 100 ? 'Full' : pct >= 80 ? 'Filling' : 'Open'}</Badge>
                <p className="truncate text-[11px] text-fg-subtle">
                  {c.captain ? `Capt. ${c.captain.displayName}` : 'No captain'}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Configure ${editing.name}` : ''}
      >
        <div className="space-y-3">
          <Field label="Display name" htmlFor="club-name">
            <Input
              id="club-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="Description" htmlFor="club-desc">
            <Textarea
              id="club-desc"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <Field label="Badge colour" htmlFor="club-color">
            <div className="flex items-center gap-2">
              <input
                id="club-color"
                type="color"
                value={form.badgeColor}
                onChange={(e) => setForm({ ...form, badgeColor: e.target.value.toUpperCase() })}
                className="h-10 w-14 rounded border border-border bg-surface"
              />
              <Input
                value={form.badgeColor}
                onChange={(e) => setForm({ ...form, badgeColor: e.target.value })}
                className="w-32 font-mono"
              />
            </div>
          </Field>
          <Field
            label="Captain (user ID)"
            htmlFor="club-captain"
            hint="Assigning a captain makes them a Club Admin. Leave blank to unassign."
          >
            <Input
              id="club-captain"
              value={form.captainId}
              onChange={(e) => setForm({ ...form, captainId: e.target.value })}
              placeholder="uuid from Users"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy}>
              Save
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
