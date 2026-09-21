'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/shared/api';

/** Sidebar groups mirror the approved admin mockup (Overview / Platform / Finance / System). */
const groups: { label: string; items: { href: string; label: string; soon?: string }[] }[] = [
  { label: 'Overview', items: [{ href: '/admin', label: 'Dashboard' }] },
  {
    label: 'Platform',
    items: [
      { href: '/admin/users', label: 'Users' },
      { href: '/admin/clubs', label: 'Clubs & Rosters' },
      { href: '/admin/competitions', label: 'Competitions' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { href: '/admin/ledger', label: 'Wallet & Ledger', soon: 'M4' },
      { href: '/admin/transactions', label: 'Transactions', soon: 'M4' },
    ],
  },
  {
    label: 'System',
    items: [
      { href: '/admin/settings', label: 'Settings' },
      { href: '/admin/content', label: 'Content', soon: 'M5' },
      { href: '/admin/audit', label: 'Audit Log', soon: 'M5' },
    ],
  },
];

export function AdminShell({ user, children }: { user: UserProfile; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className="flex min-h-full flex-1">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface md:flex">
        <div className="flex h-14 items-center gap-2 px-5">
          <span className="font-mono text-lg font-bold tracking-[0.08em]">A — Z</span>
          <span className="label-caps">Admin</span>
        </div>
        <nav className="flex-1 space-y-5 px-3 py-2" aria-label="Admin">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="label-caps px-3 pb-2 text-[9px]">{g.label}</p>
              {g.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== '/admin' && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.soon ? '#' : item.href}
                    aria-disabled={!!item.soon || undefined}
                    className={cn(
                      'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm',
                      active
                        ? 'bg-accent-soft font-semibold text-fg'
                        : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                      item.soon && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <span
                      className={cn(
                        'h-2 w-2 rounded-[2px] border',
                        active ? 'border-accent bg-accent' : 'border-border-strong',
                      )}
                      aria-hidden
                    />
                    {item.label}
                    {item.soon ? (
                      <span className="label-caps ml-auto text-[9px]">{item.soon}</span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-3 px-2 py-1">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-accent font-mono font-bold text-accent-fg">
              P
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.displayName}</p>
              <p className="text-[12px] text-fg-muted">Platform Admin · full access</p>
            </div>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-bg/85 px-4 backdrop-blur sm:px-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-sm text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="h-4 w-4" /> Player view
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
