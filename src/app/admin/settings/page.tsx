import type { Metadata } from 'next';
import { SettingsForm } from '@/components/admin/settings-form';
import { getPlatformSettings } from '@/server/settings/settings';

export const metadata: Metadata = { title: 'Platform settings' };

export default async function AdminSettingsPage() {
  const s = await getPlatformSettings();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h1 font-bold uppercase">Platform settings</h1>
        <p className="mt-1 text-sm text-fg-muted">Configuration, not code — changes are audited.</p>
      </div>
      <SettingsForm
        initial={{
          rosterCapacity: s.rosterCapacity,
          minRosterToStart: s.minRosterToStart,
          platformFeePercent: s.platformFeePercent,
        }}
      />
    </div>
  );
}
