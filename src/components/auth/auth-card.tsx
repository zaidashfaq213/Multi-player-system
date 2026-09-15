import type { ReactNode } from 'react';

export function AuthCard({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="card p-6 sm:p-8">
      <p className="label-caps">{eyebrow}</p>
      <h1 className="mt-2 text-h2 font-bold">{title}</h1>
      {subtitle ? <p className="mt-1 text-sm text-fg-muted">{subtitle}</p> : null}
      <div className="mt-6">{children}</div>
      {footer ? (
        <div className="mt-6 border-t border-border pt-4 text-center text-sm text-fg-muted">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
