import { CheckCircleIcon, InfoIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Button } from '../Button';
import { IconButton } from '../IconButton';
import type { ToastOptions } from './toastContext';

const TONES = {
  success: { Icon: CheckCircleIcon, className: 'text-success' },
  error: { Icon: WarningCircleIcon, className: 'text-destructive-text' },
  info: { Icon: InfoIcon, className: 'text-primary' },
} as const;

interface ToastProps extends ToastOptions {
  id: number;
  onDismiss: (id: number) => void;
}

export function Toast({ id, tone, title, description, action, onDismiss }: ToastProps) {
  const [paused, setPaused] = useState(false);
  // Toast có nút cần thời gian lâu hơn để kịp bấm
  const duration = action === undefined ? 5000 : 15000;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => { onDismiss(id); }, duration);
    return () => { clearTimeout(timer); };
  }, [id, duration, paused, onDismiss]);

  const { Icon, className } = TONES[tone];
  const pause = () => { setPaused(true); };
  const resume = () => { setPaused(false); };
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      onMouseEnter={pause} onMouseLeave={resume} onFocus={pause} onBlur={resume}
      className="animate-rise pointer-events-auto flex items-start gap-3 rounded-card border border-border bg-card p-4 shadow-overlay"
    >
      <Icon size={20} weight="fill" className={`shrink-0 ${className}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {description !== undefined && <p className="mt-0.5 text-muted-foreground">{description}</p>}
        {action !== undefined && (
          <Button className="mt-3" onClick={() => { action.onClick(); onDismiss(id); }}>{action.label}</Button>
        )}
      </div>
      <IconButton label="Đóng thông báo" icon={<XIcon size={16} />} onClick={() => { onDismiss(id); }} />
    </div>
  );
}
