import type { Metadata } from 'next';
import { CompetitionForm } from '@/components/admin/competition-form';

export const metadata: Metadata = { title: 'New competition' };

export default function NewCompetitionPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-h1 font-bold uppercase">New competition</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Saved as a draft. Players only see it once you open entries.
        </p>
      </div>
      <div className="card p-6">
        <CompetitionForm />
      </div>
    </div>
  );
}
