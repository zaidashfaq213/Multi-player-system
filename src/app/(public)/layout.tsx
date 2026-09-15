import { PublicNav } from '@/components/layout/public-nav';
import { Footer } from '@/components/layout/footer';
import { getCurrentUser } from '@/server/auth/current-user';

export default async function PublicLayout({ children }: LayoutProps<'/'>) {
  const user = await getCurrentUser();
  return (
    <>
      <PublicNav user={user} />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
