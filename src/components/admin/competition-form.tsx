'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { api } from '@/lib/api';
import { applyApiErrors } from '@/lib/forms';
import type { CompetitionDetail, CompetitionListItem } from '@/shared/api';
import { CompetitionFormat, CompetitionType } from '@/shared/enums';
import type { z } from 'zod';
import { createCompetitionSchema, type CreateCompetitionInput } from '@/shared/validation';

type FormValues = z.input<typeof createCompetitionSchema>;

const FIELDS = [
  'name',
  'slug',
  'description',
  'rules',
  'type',
  'format',
  'entryFeeMinor',
  'platformFeeBps',
  'prizePoolMinor',
  'rosterCapacity',
  'minRosterToStart',
  'roundCount',
  'roundIntervalMinutes',
  'legs',
  'knockoutSeeding',
  'entryOpensAt',
  'entryDeadlineAt',
  'rosterLockAt',
  'startsAt',
  'endsAt',
] as const;

const toLocal = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toIso = (local: string | null | undefined) => (local ? new Date(local).toISOString() : null);

/** R12.1 create + R12.2 edit. Money is entered in major units and sent as minor units. */
export function CompetitionForm({
  existing,
  lockedFields = [],
}: {
  existing?: CompetitionDetail;
  lockedFields?: string[];
}) {
  const router = useRouter();
  const [formError, setFormError] = useState('');
  const locked = new Set(lockedFields);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues, unknown, CreateCompetitionInput>({
    resolver: zodResolver(createCompetitionSchema),
    defaultValues: existing
      ? {
          name: existing.name,
          slug: existing.slug,
          description: existing.description ?? '',
          rules: existing.rules ?? '',
          type: existing.type,
          format: existing.format,
          gameMode: existing.gameMode,
          currency: existing.currency,
          entryFeeMinor: Number(existing.entryFee.minor),
          platformFeeBps: existing.platformFeeBps,
          prizePoolMinor: Number(existing.fees.basePrizePool.minor),
          rosterCapacity: existing.rosterCapacity,
          minRosterToStart: existing.minRosterToStart,
          roundCount: existing.roundCount,
          roundIntervalMinutes: 1440,
          legs: existing.legs,
          knockoutSeeding: 'alphabetical',
          allowPartialRosters: false,
          entryOpensAt: existing.entryOpensAt,
          entryDeadlineAt: existing.entryDeadlineAt,
          rosterLockAt: existing.rosterLockAt,
          startsAt: existing.startsAt,
          endsAt: existing.endsAt,
          tieBreakRules: existing.tieBreakRules as never,
          gameSettings: {},
        }
      : {
          name: '',
          type: CompetitionType.MAIN_CHAMPIONSHIP,
          format: CompetitionFormat.ROUND_ROBIN,
          currency: 'USD',
          entryFeeMinor: 0,
          platformFeeBps: 1000,
          prizePoolMinor: 0,
          roundIntervalMinutes: 1440,
          legs: 1,
          knockoutSeeding: 'alphabetical',
          allowPartialRosters: false,
          tieBreakRules: ['total_points', 'head_to_head', 'highest_individual'],
          gameSettings: {},
        },
  });
  const format = useWatch({ control, name: 'format' });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    const body: Record<string, unknown> = { ...values };
    for (const k of [
      'entryOpensAt',
      'entryDeadlineAt',
      'rosterLockAt',
      'startsAt',
      'endsAt',
    ] as const)
      body[k] = toIso(values[k] as string | null | undefined);
    if (existing) for (const k of Object.keys(body)) if (locked.has(k)) delete body[k];
    try {
      if (existing) {
        await api(`/admin/competitions/${existing.id}`, { method: 'PATCH', body });
        toast.success('Competition saved.');
        router.refresh();
      } else {
        const res = await api<{ competition: CompetitionListItem }>('/admin/competitions', {
          method: 'POST',
          body,
        });
        toast.success('Draft created.');
        router.push(`/admin/competitions/${res.competition.id}`);
      }
    } catch (err) {
      const msg = applyApiErrors(err, setError, FIELDS as unknown as (keyof FormValues)[]);
      if (msg) setFormError(msg);
    }
  });

  const dis = (k: string) => locked.has(k);
  const cents = { setValueAs: (v: string) => (v === '' ? 0 : Math.round(Number(v) * 100)) };

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {formError ? <Alert tone="danger">{formError}</Alert> : null}
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" error={errors.name?.message} className="sm:col-span-2">
          <Input id="name" invalid={!!errors.name} disabled={dis('name')} {...register('name')} />
        </Field>
        <Field label="Type" htmlFor="type" error={errors.type?.message}>
          <Select id="type" disabled={dis('type')} {...register('type')}>
            <option value={CompetitionType.MAIN_CHAMPIONSHIP}>Main championship</option>
            <option value={CompetitionType.WEEKEND}>Weekend competition</option>
            <option value={CompetitionType.SPECIAL_EVENT}>Special event</option>
            <option value={CompetitionType.PRACTICE}>Free practice</option>
          </Select>
        </Field>
        <Field
          label="Format"
          htmlFor="format"
          hint="Fixed once entry opens."
          error={errors.format?.message}
        >
          <Select id="format" disabled={dis('format')} {...register('format')}>
            <option value={CompetitionFormat.ROUND_ROBIN}>Round robin (league table)</option>
            <option value={CompetitionFormat.KNOCKOUT}>Knockout (bracket)</option>
          </Select>
        </Field>
        <Field
          label="Description"
          htmlFor="description"
          error={errors.description?.message}
          className="sm:col-span-2"
        >
          <Textarea id="description" {...register('description')} />
        </Field>
        <Field
          label="Rules (shown before entry)"
          htmlFor="rules"
          error={errors.rules?.message}
          className="sm:col-span-2"
        >
          <Textarea id="rules" className="min-h-32" {...register('rules')} />
        </Field>
      </section>

      <section>
        <p className="label-caps mb-3">Money (R05.3 — shown to players before entry)</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Entry fee per player ($)"
            htmlFor="entryFeeMinor"
            error={errors.entryFeeMinor?.message}
          >
            <Input
              id="entryFeeMinor"
              type="number"
              step="0.01"
              min="0"
              defaultValue={existing ? Number(existing.entryFee.minor) / 100 : 0}
              disabled={dis('entryFeeMinor')}
              {...register('entryFeeMinor', cents)}
            />
          </Field>
          <Field
            label="Platform fee (%)"
            htmlFor="platformFeeBps"
            error={errors.platformFeeBps?.message}
          >
            <Input
              id="platformFeeBps"
              type="number"
              step="0.5"
              min="0"
              max="100"
              defaultValue={existing ? existing.platformFeeBps / 100 : 10}
              disabled={dis('platformFeeBps')}
              {...register('platformFeeBps', {
                setValueAs: (v: string) => Math.round(Number(v || 0) * 100),
              })}
            />
          </Field>
          <Field
            label="Guaranteed base pool ($)"
            htmlFor="prizePoolMinor"
            error={errors.prizePoolMinor?.message}
          >
            <Input
              id="prizePoolMinor"
              type="number"
              step="0.01"
              min="0"
              defaultValue={existing ? Number(existing.fees.basePrizePool.minor) / 100 : 0}
              disabled={dis('prizePoolMinor')}
              {...register('prizePoolMinor', cents)}
            />
          </Field>
        </div>
      </section>

      <section>
        <p className="label-caps mb-3">Structure</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Seats per club"
            htmlFor="rosterCapacity"
            error={errors.rosterCapacity?.message}
          >
            <Input
              id="rosterCapacity"
              type="number"
              min="1"
              max="100"
              placeholder="10"
              disabled={dis('rosterCapacity')}
              {...register('rosterCapacity', {
                setValueAs: (v: string) => (v === '' ? undefined : Number(v)),
              })}
            />
          </Field>
          <Field
            label="Minimum seats to start"
            htmlFor="minRosterToStart"
            error={errors.minRosterToStart?.message}
          >
            <Input
              id="minRosterToStart"
              type="number"
              min="1"
              max="100"
              placeholder="10"
              {...register('minRosterToStart', {
                setValueAs: (v: string) => (v === '' ? undefined : Number(v)),
              })}
            />
          </Field>
          <Field
            label="Hours between rounds"
            htmlFor="roundIntervalMinutes"
            error={errors.roundIntervalMinutes?.message}
          >
            <Input
              id="roundIntervalMinutes"
              type="number"
              min="1"
              defaultValue={24}
              {...register('roundIntervalMinutes', {
                setValueAs: (v: string) => Math.round(Number(v || 24) * 60),
              })}
            />
          </Field>
          {format === CompetitionFormat.ROUND_ROBIN ? (
            <>
              <Field
                label="Legs"
                htmlFor="legs"
                hint="2 = home and away"
                error={errors.legs?.message}
              >
                <Select id="legs" {...register('legs', { valueAsNumber: true })}>
                  <option value={1}>Single round robin</option>
                  <option value={2}>Double round robin</option>
                </Select>
              </Field>
              <Field
                label="Round cap (optional)"
                htmlFor="roundCount"
                hint="Leave blank to play every pairing."
                error={errors.roundCount?.message}
              >
                <Input
                  id="roundCount"
                  type="number"
                  min="1"
                  max="64"
                  {...register('roundCount', {
                    setValueAs: (v: string) => (v === '' ? undefined : Number(v)),
                  })}
                />
              </Field>
            </>
          ) : (
            <Field
              label="Seeding"
              htmlFor="knockoutSeeding"
              error={errors.knockoutSeeding?.message}
            >
              <Select id="knockoutSeeding" {...register('knockoutSeeding')}>
                <option value="alphabetical">Alphabetical (A = seed 1)</option>
                <option value="random">Random draw</option>
              </Select>
            </Field>
          )}
        </div>
      </section>

      <section>
        <p className="label-caps mb-3">Schedule (your local time)</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ['entryOpensAt', 'Entry opens'],
              ['entryDeadlineAt', 'Entry deadline'],
              ['rosterLockAt', 'Roster lock'],
              ['startsAt', 'Starts'],
              ['endsAt', 'Ends'],
            ] as const
          ).map(([k, label]) => (
            <Field key={k} label={label} htmlFor={k} error={errors[k]?.message}>
              <Input
                id={k}
                type="datetime-local"
                defaultValue={toLocal(existing?.[k])}
                {...register(k, { setValueAs: (v: string) => (v ? v : null) })}
              />
            </Field>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <Button type="submit" loading={isSubmitting}>
          {existing ? 'Save changes' : 'Create draft'}
        </Button>
        {locked.size ? (
          <p className="text-[12px] text-fg-muted">Locked: {[...locked].join(', ')}</p>
        ) : null}
      </div>
    </form>
  );
}
