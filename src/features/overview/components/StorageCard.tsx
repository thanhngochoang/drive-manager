import { cn } from '@/lib/cn';
import { formatBytes, formatPercent } from '@/lib/format';
import type { Quota } from '@/types/drive';
import { Card } from '@/ui/Card';
import { ProgressBar } from '@/ui/ProgressBar';

export function StorageCard({ quota }: { quota: Quota }) {
  const { limit, usage, driveUsage, trashUsage, otherUsage } = quota;
  const max = limit ?? usage;
  const parts = [
    { label: 'File Drive', value: Math.max(0, driveUsage - trashUsage), className: 'bg-primary' },
    { label: 'Thùng rác', value: trashUsage, className: 'bg-warning' },
    { label: 'Gmail và Photos', value: otherUsage, className: 'bg-muted-foreground' },
  ];
  const legend = limit === null
    ? parts
    : [...parts, { label: 'Còn trống', value: Math.max(0, limit - usage), className: 'bg-border' }];
  return (
    <Card className="flex shrink-0 flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-semibold tabular-nums">{formatBytes(usage)}</span>
        <span className="text-muted-foreground tabular-nums">
          {limit === null ? 'đã dùng, tài khoản không giới hạn' : `đã dùng trong ${formatBytes(limit)} (${formatPercent(usage / limit)})`}
        </span>
      </div>
      <ProgressBar size="lg" label="Dung lượng đã dùng" max={max} segments={parts} />
      <ul className="flex flex-wrap gap-x-8 gap-y-3">
        {legend.map(({ label, value, className }) => (
          <li key={label} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn('size-2.5 rounded-sm', className)} />
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium tabular-nums">{formatBytes(value)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
