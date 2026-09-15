import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** KPI tile per the admin dashboard mockup: mono label, large number, optional delta line. */
export function Stat({
  label,
  value,
  delta,
  accent,
  className,
}: {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('card px-5 py-4', className)}>
      <p className="label-caps">{label}</p>
      <p className={cn('mt-2 mono-num text-3xl font-semibold', accent ? 'text-accent' : 'text-fg')}>
        {value}
      </p>
      {delta ? <p className="mt-1 text-[12px] text-fg-muted">{delta}</p> : null}
    </div>
  );
}
