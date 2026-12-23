import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from '../Spinner';

const VARIANTS = {
  primary: 'bg-primary text-on-primary hover:opacity-90',
  secondary: 'border border-border-control bg-card text-foreground hover:bg-hover',
  ghost: 'text-foreground hover:bg-hover',
  destructive: 'bg-destructive text-on-destructive hover:opacity-90',
} as const;

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
  icon?: ReactNode;
  loading?: boolean;
}

export function Button({
  variant = 'secondary', icon, loading = false, disabled, className, children, ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-control px-3.5 text-sm font-medium whitespace-nowrap',
        'transition-[opacity,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant], className,
      )}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}
