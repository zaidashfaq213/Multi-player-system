'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { applyApiErrors } from '@/lib/forms';
import { resetPasswordSchema, type ResetPasswordInput } from '@/shared/validation';

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await api('/auth/reset-password', { method: 'POST', body: values });
      toast.success('Password updated. Sign in with your new password.');
      router.replace('/login');
    } catch (err) {
      setFormError(applyApiErrors(err, setError, ['password']));
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {formError ? <Alert tone="danger">{formError}</Alert> : null}
      <input type="hidden" {...register('token')} />
      <Field
        label="New password"
        htmlFor="password"
        hint="At least 8 characters with an uppercase letter and a number."
        error={errors.password?.message}
      >
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          invalid={!!errors.password}
          {...register('password')}
        />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
        Set new password
      </Button>
    </form>
  );
}
