import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONES = {
  neutral: 'text-muted-foreground',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
} as const;

interface BadgeProps {
  tone?: keyof typeof TONES;
  icon?: ReactNode;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', icon, children }: BadgeProps) {
  return (
    <span className={cn(
      'inline-flex shrink-0 items-center gap-1 rounded border border-current px-1.5 text-xs font-medium whitespace-nowrap',
      TONES[tone],
    )}>
      {icon}{children}
    </span>
  );
}
