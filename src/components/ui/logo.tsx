import Link from 'next/link';
import { cn } from '@/lib/utils';

export function Logo({
  href = '/',
  className,
  subtitle = 'Club League',
}: {
  href?: string;
  className?: string;
  subtitle?: string;
}) {
  return (
    <Link href={href} className={cn('inline-flex items-baseline gap-2', className)}>
      <span className="font-mono text-lg font-bold tracking-[0.08em] text-fg">A — Z</span>
      <span className="label-caps">{subtitle}</span>
    </Link>
  );
}
