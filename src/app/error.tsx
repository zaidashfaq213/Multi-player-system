'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="label-caps">Error</p>
      <h1 className="mt-2 text-h1 font-bold">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-fg-muted">
        The problem has been logged{error.digest ? ` (ref ${error.digest})` : ''}.
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
