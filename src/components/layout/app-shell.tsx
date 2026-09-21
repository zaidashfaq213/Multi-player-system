'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Logo } from '@/components/ui/logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/shared/api';
import { UserRole } from '@/shared/enums';

const nav: { href: string; label: string; Icon: typeof LayoutDashboard; soon?: boolean }[] = [
  { href: '/dashboard', label: 'Home', Icon: LayoutDashboard },
  { href: '/clubs', label: 'Clubs', Icon: Users },
  { href: '/competitions', label: 'Competitions', Icon: Trophy },
  { href: '/wallet', label: 'Wallet', Icon: Wallet },
  { href: '/settings', label: 'Settings', Icon: Settings },
];

export function AppShell({ user, children }: { user: UserProfile; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    toast.success('Signed out.');
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="flex min-h-full flex-1">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface md:flex">
        <div className="flex h-14 items-center px-5">
          <Logo />
        </div>
        <nav className="flex-1 space-y-0.5 px-3 py-2" aria-label="Application">
          {nav.map(({ href, label, Icon, soon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={soon ? '#' : href}
                aria-disabled={soon || undefined}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-accent-soft font-semibold text-fg'
                    : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                  soon && 'cursor-not-allowed opacity-50',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
                {soon ? <span className="label-caps ml-auto text-[9px]">M4</span> : null}
              </Link>
            );
          })}
          {user.role === UserRole.PLATFORM_ADMIN ? (
            <Link
              href="/admin"
              className="mt-4 flex items-center gap-3 rounded-md px-3 py-2 text-sm text-accent hover:bg-surface-2"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden /> Admin back office
            </Link>
          ) : null}
        </nav>
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-3 px-2 py-1">
            <Avatar name={user.displayName} src={user.avatarThumbUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{user.displayName}</p>
              <p className="truncate text-[12px] text-fg-muted">@{user.username}</p>
            </div>
            {user.role !== UserRole.PLAYER ? (
              <Shield className="h-4 w-4 text-accent" aria-label={user.role} />
            ) : null}
          </div>
          <Button variant="ghost" size="sm" className="mt-1 w-full justify-start" onClick={signOut}>
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-bg/85 px-4 backdrop-blur sm:px-6">
          <div className="md:hidden">
            <Logo />
          </div>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Breadcrumb">
            <span className="label-caps">{pathname.split('/')[1] || 'home'}</span>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              className="md:hidden"
              onClick={signOut}
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <nav
          className="sticky bottom-0 flex border-t border-border bg-surface md:hidden"
          aria-label="Mobile"
        >
          {nav
            .filter((n) => !n.soon)
            .map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-2 text-[11px]',
                  pathname.startsWith(href) ? 'text-accent' : 'text-fg-muted',
                )}
              >
                <Icon className="h-4 w-4" /> {label}
              </Link>
            ))}
        </nav>
      </div>
    </div>
  );
}
