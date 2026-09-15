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
import { registerSchema, type RegisterInput } from '@/shared/validation';
import type { AuthResponse } from '@/shared/api';

const FIELDS = ['email', 'username', 'password', 'dateOfBirth', 'displayName'] as const;

export function RegisterForm() {
  const router = useRouter();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', username: '', password: '', dateOfBirth: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await api<AuthResponse>('/auth/register', { method: 'POST', body: values });
      toast.success('Account created. Check your email to verify it.');
      router.replace('/dashboard');
      router.refresh();
    } catch (err) {
      setFormError(applyApiErrors(err, setError, FIELDS));
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {formError ? <Alert tone="danger">{formError}</Alert> : null}
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          invalid={!!errors.email}
          {...register('email')}
        />
      </Field>
      <Field
        label="Username"
        htmlFor="username"
        hint="3–20 characters. This is your public handle."
        error={errors.username?.message}
      >
        <Input
          id="username"
          autoComplete="username"
          placeholder="amara_a"
          invalid={!!errors.username}
          {...register('username')}
        />
      </Field>
      <Field
        label="Password"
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
      <Field
        label="Date of birth"
        htmlFor="dateOfBirth"
        hint="You must be 18 or older to enter paid competitions."
        error={errors.dateOfBirth?.message}
      >
        <Input
          id="dateOfBirth"
          type="date"
          autoComplete="bday"
          invalid={!!errors.dateOfBirth}
          {...register('dateOfBirth')}
        />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
        Create account
      </Button>
      <p className="text-center text-[12px] text-fg-subtle">
        By joining you agree to the competition rules and fair-play policy.
      </p>
    </form>
  );
}
