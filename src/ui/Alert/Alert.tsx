import { InfoIcon, WarningCircleIcon, WarningIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONES = {
  info: { Icon: InfoIcon, className: 'text-primary' },
  warning: { Icon: WarningIcon, className: 'text-warning' },
  error: { Icon: WarningCircleIcon, className: 'text-destructive-text' },
} as const;

interface AlertProps {
  tone: keyof typeof TONES;
  title?: string;
  children?: ReactNode;
}

export function Alert({ tone, title, children }: AlertProps) {
  const { Icon, className } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'note'}
      className="flex gap-3 rounded-control border border-border bg-background p-3 text-left"
    >
      <Icon size={20} weight="fill" aria-hidden="true" className={cn('shrink-0', className)} />
      <div className="min-w-0">
        {title !== undefined && <p className="font-medium">{title}</p>}
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}
