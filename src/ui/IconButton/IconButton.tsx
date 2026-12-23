import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Tooltip } from '../Tooltip';

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  label: string;
  icon: ReactNode;
}

export function IconButton({ label, icon, className, ...props }: IconButtonProps) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        className={cn(
          'inline-flex size-8 shrink-0 items-center justify-center rounded-control text-muted-foreground',
          'transition-colors duration-150 hover:bg-hover hover:text-foreground',
          'disabled:cursor-not-allowed disabled:opacity-50', className,
        )}
        {...props}
      >
        {icon}
      </button>
    </Tooltip>
  );
}
