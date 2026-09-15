'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, ApiClientError } from '@/lib/api';

/** R02.2 — unverified accounts see this everywhere in the app. */
export function VerifyBanner({ email }: { email: string }) {
  const [loading, setLoading] = useState(false);
  async function resend() {
    setLoading(true);
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      toast.success('Verification email sent.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Could not send email.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <Alert
      tone="warning"
      title="Verify your email to unlock competitions"
      action={
        <Button size="sm" variant="outline" loading={loading} onClick={resend}>
          Resend verification email
        </Button>
      }
    >
      We sent a link to <strong className="text-fg">{email}</strong>. Until you verify, you can
      browse but not join a club.
    </Alert>
  );
}
