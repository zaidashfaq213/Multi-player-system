'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, Smartphone, Tablet, HelpCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api';
import { applyApiErrors } from '@/lib/forms';
import { formatRelative } from '@/lib/utils';
import type { SessionInfo } from '@/shared/api';
import { DeviceType } from '@/shared/enums';
import { changePasswordSchema, type ChangePasswordInput } from '@/shared/validation';

const icons = {
  [DeviceType.DESKTOP]: Laptop,
  [DeviceType.MOBILE]: Smartphone,
  [DeviceType.TABLET]: Tablet,
  [DeviceType.BOT]: HelpCircle,
  [DeviceType.UNKNOWN]: HelpCircle,
};

/** R02.11 — sessions list with per-session revoke; R02.4/R02.6 — change password, logout everywhere. */
export function SecurityPanel() {
  const router = useRouter();
  const qc = useQueryClient();
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: () => api<{ sessions: SessionInfo[] }>('/auth/sessions'),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => api(`/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Session signed out.');
      void qc.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Failed.'),
  });

  const logoutAll = useMutation({
    mutationFn: () => api('/auth/logout-all', { method: 'POST' }),
    onSuccess: () => {
      toast.success('Signed out everywhere.');
      router.replace('/login');
      router.refresh();
    },
  });

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const onChangePassword = handleSubmit(async (values) => {
    try {
      await api('/auth/change-password', { method: 'POST', body: values });
      toast.success('Password changed. Other devices were signed out.');
      reset();
      void qc.invalidateQueries({ queryKey: ['sessions'] });
    } catch (err) {
      const msg = applyApiErrors(err, setError, ['currentPassword', 'newPassword']);
      if (msg) toast.error(msg);
    }
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader eyebrow="Password" title="Change password" />
        <CardBody>
          <form onSubmit={onChangePassword} className="space-y-4" noValidate>
            <Field
              label="Current password"
              htmlFor="currentPassword"
              error={errors.currentPassword?.message}
            >
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                invalid={!!errors.currentPassword}
                {...register('currentPassword')}
              />
            </Field>
            <Field
              label="New password"
              htmlFor="newPassword"
              hint="At least 8 characters with an uppercase letter and a number."
              error={errors.newPassword?.message}
            >
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                invalid={!!errors.newPassword}
                {...register('newPassword')}
              />
            </Field>
            <Button type="submit" loading={isSubmitting}>
              Update password
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          eyebrow="Devices"
          title="Active sessions"
          action={
            <Button
              size="sm"
              variant="danger-outline"
              loading={logoutAll.isPending}
              onClick={() => logoutAll.mutate()}
            >
              Sign out all devices
            </Button>
          }
        />
        <CardBody className="p-0">
          {sessions.isLoading ? (
            <p className="px-5 py-6 text-sm text-fg-muted">Loading…</p>
          ) : (
            <ul className="divide-y divide-border">
              {sessions.data?.sessions.map((s) => {
                const Icon = icons[s.deviceType];
                return (
                  <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <Icon className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {s.deviceLabel}{' '}
                        {s.current ? (
                          <Badge tone="accent" className="ml-1">
                            This device
                          </Badge>
                        ) : null}
                      </p>
                      <p className="text-[12px] text-fg-muted">
                        {s.ipAddress ?? 'Unknown IP'}
                        {s.location ? ` · ${s.location}` : ''} · active{' '}
                        {formatRelative(s.lastActiveAt)}
                      </p>
                    </div>
                    {!s.current ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={revoke.isPending && revoke.variables === s.id}
                        onClick={() => revoke.mutate(s.id)}
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
