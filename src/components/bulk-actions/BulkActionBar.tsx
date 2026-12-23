import type { ReactNode } from 'react';
import { formatBytes, formatCount } from '@/lib/format';
import { Button } from '@/ui/Button';

interface BulkActionBarProps {
  count: number;
  size: number;
  onClear: () => void;
  children: ReactNode;
}

export function BulkActionBar({ count, size, onClear, children }: BulkActionBarProps) {
  if (count === 0) return null;
  return (
    <div role="region" aria-label="Mục đã chọn" className="animate-rise flex shrink-0 items-center gap-2 rounded-card border border-border bg-card px-4 py-3">
      <p aria-live="polite" className="min-w-0 flex-1 truncate tabular-nums">
        <span className="font-semibold">Đã chọn {formatCount(count)}</span>
        <span className="text-muted-foreground">, {formatBytes(size)}</span>
      </p>
      <Button variant="ghost" onClick={onClear}>Bỏ chọn</Button>
      {children}
    </div>
  );
}
