import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { VerifyEmailClient } from '@/components/auth/verify-email-client';

export const metadata: Metadata = { title: 'Verify email' };

export default async function VerifyEmailPage({ searchParams }: PageProps<'/verify-email'>) {
  const { token } = await searchParams;
  return (
    <AuthCard eyebrow="One last step" title="Email verification">
      <VerifyEmailClient token={typeof token === 'string' ? token : null} />
    </AuthCard>
  );
}
