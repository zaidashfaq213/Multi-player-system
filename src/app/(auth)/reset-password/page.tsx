import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthCard } from '@/components/auth/auth-card';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { Alert } from '@/components/ui/alert';

export const metadata: Metadata = { title: 'Reset password' };

export default async function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  const { token } = await searchParams;
  const value = typeof token === 'string' ? token : null;
  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Choose a new password"
      subtitle="All other devices will be signed out."
      footer={
        <Link href="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      {value ? (
        <ResetPasswordForm token={value} />
      ) : (
        <Alert tone="danger">This link is missing its reset token. Request a new one.</Alert>
      )}
    </AuthCard>
  );
}
