import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Competitions' };

/** Populated in Milestone 2 (competition engine). Kept routable so navigation is stable. */
export default function CompetitionsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
      <p className="label-caps">Competitions</p>
      <h1 className="mt-2 text-h1 font-bold">Opening with the first competition</h1>
      <p className="mx-auto mt-3 max-w-md text-fg-muted">
        Founding clubs are forming. Create your account now so you are ready when entries open.
      </p>
      <Link href="/register" className="mt-6 inline-block">
        <Button>Create account</Button>
      </Link>
    </div>
  );
}
