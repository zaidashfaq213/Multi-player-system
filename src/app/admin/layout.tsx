import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/admin-shell';
import { getCurrentUser } from '@/server/auth/current-user';
import { UserRole } from '@/shared/enums';

/** Defence in depth: proxy.ts redirects optimistically; this layout enforces the role server-side. */
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin');
  if (user.role !== UserRole.PLATFORM_ADMIN) redirect('/dashboard?denied=admin');
  return <AdminShell user={user}>{children}</AdminShell>;
}
