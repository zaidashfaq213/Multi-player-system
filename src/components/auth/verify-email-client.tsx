'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, ApiClientError } from '@/lib/api';

/** Consumes the token from the email link (R02.2). */
export function VerifyEmailClient({ token }: { token: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'error'>(
    token ? 'working' : 'error',
  );
  const [message, setMessage] = useState(
    token ? '' : 'This link is missing its verification token.',
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then(() => {
        if (cancelled) return;
        setState('done');
        router.refresh();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState('error');
        setMessage(err instanceof ApiClientError ? err.message : 'Verification failed.');
      });
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  if (state === 'working') return <Alert tone="info">Verifying your email…</Alert>;
  if (state === 'done') {
    return (
      <Alert
        tone="success"
        title="Email verified"
        action={
          <Link href="/dashboard">
            <Button size="sm">Go to your dashboard</Button>
          </Link>
        }
      >
        You can now join a club and enter competitions.
      </Alert>
    );
  }
  return (
    <Alert
      tone="danger"
      title="Link not valid"
      action={
        <Link href="/dashboard">
          <Button size="sm" variant="outline">
            Request a new link
          </Button>
        </Link>
      }
    >
      {message}
    </Alert>
  );
}
