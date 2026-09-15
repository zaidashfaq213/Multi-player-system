import { cn } from '@/lib/utils';

interface CrestProps {
  letter: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  muted?: boolean;
}

const sizes = {
  sm: 'h-6 w-6 text-[11px]',
  md: 'h-8 w-8 text-sm',
  lg: 'h-11 w-11 text-lg',
  xl: 'h-16 w-16 text-2xl',
};

/** Club letter tile — the crest used everywhere a club is referenced (mockups: A–Z tiles). */
export function Crest({ letter, color, size = 'md', className, muted }: CrestProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-sm font-mono font-bold text-white shadow-sm',
        sizes[size],
        muted && 'opacity-40',
        className,
      )}
      style={{ backgroundColor: color ?? 'var(--surface-3)' }}
      aria-label={`Club ${letter}`}
    >
      {letter}
    </span>
  );
}
