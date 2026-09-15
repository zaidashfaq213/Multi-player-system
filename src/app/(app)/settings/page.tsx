import type { Metadata } from 'next';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ProfileForm } from '@/components/settings/profile-form';
import { getCurrentUser } from '@/server/auth/current-user';

export const metadata: Metadata = { title: 'Profile settings' };

export default async function ProfileSettingsPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <Card>
      <CardHeader eyebrow="Public profile" title="How other players see you" />
      <CardBody>
        <ProfileForm user={user} />
      </CardBody>
    </Card>
  );
}
