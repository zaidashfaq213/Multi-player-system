import { cn, initials } from '@/lib/utils';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizes = {
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-xl',
};

/** Falls back to initials when no avatar is set (R14.8 parity with mobile). */
export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- avatars come from object storage with signed/immutable URLs
    <img
      src={src}
      alt={name}
      className={cn('rounded-full object-cover bg-surface-2', sizes[size], className)}
    />
  ) : (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-surface-3 font-semibold text-fg-muted',
        sizes[size],
        className,
      )}
      aria-label={name}
    >
      {initials(name) || '?'}
    </span>
  );
}
