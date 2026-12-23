import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface InputProps extends ComponentProps<'input'> {
  label: string;
  icon?: ReactNode;
}

export function Input({ label, icon, className, ...props }: InputProps) {
  return (
    <div className={cn('relative', className)}>
      {icon !== undefined && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
          {icon}
        </span>
      )}
      <input
        aria-label={label}
        className={cn(
          'h-9 w-full rounded-control border border-border-control bg-card pr-3 text-sm select-text placeholder:text-muted-foreground',
          icon === undefined ? 'pl-3' : 'pl-9',
        )}
        {...props}
      />
    </div>
  );
}
