import Link from 'next/link';
import { SettingsTabs } from '@/components/settings/settings-tabs';

export default function SettingsLayout({ children }: LayoutProps<'/settings'>) {
  return (
    <div className="mx-auto max-w-5xl">
      <p className="label-caps">Account</p>
      <h1 className="mt-1 text-h1 font-bold">Settings</h1>
      <SettingsTabs />
      <div className="mt-6">{children}</div>
      <p className="mt-10 text-[12px] text-fg-subtle">
        Need help? See the{' '}
        <Link href="/rules" className="underline">
          rules
        </Link>
        .
      </p>
    </div>
  );
}
