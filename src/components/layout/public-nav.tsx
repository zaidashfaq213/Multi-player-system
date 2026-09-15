import Link from 'next/link';
import { Logo } from '@/components/ui/logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import type { UserProfile } from '@/shared/api';

const links = [
  { href: '/clubs', label: 'Clubs' },
  { href: '/competitions', label: 'Competitions' },
  { href: '/standings', label: 'Standings' },
  { href: '/rules', label: 'Rules' },
];

export function PublicNav({ user }: { user: UserProfile | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm text-fg-muted transition-colors hover:text-fg"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Link
              href="/dashboard"
              className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-surface-2"
            >
              <Avatar name={user.displayName} src={user.avatarThumbUrl} size="sm" />
              <span className="hidden text-sm font-medium sm:inline">{user.displayName}</span>
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden sm:block">
                <Button variant="outline" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">Join now</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
