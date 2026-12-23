import { formatBytes } from '@/lib/format';
import type { Quota } from '@/types/drive';
import { ProgressBar } from '@/ui/ProgressBar';

const NEARLY_FULL = 0.9;

export function QuotaMeter({ quota: { limit, usage } }: { quota: Quota }) {
  if (limit === null) {
    return <p className="px-2 text-xs text-muted-foreground tabular-nums">Đã dùng {formatBytes(usage)}</p>;
  }
  const nearlyFull = usage / limit >= NEARLY_FULL;
  return (
    <div className="flex flex-col gap-1.5 px-2">
      <p className="text-xs text-muted-foreground tabular-nums">
        {formatBytes(usage)} / {formatBytes(limit)}
        {nearlyFull && <span className="font-medium text-warning"> · Sắp đầy</span>}
      </p>
      <ProgressBar
        label="Dung lượng đã dùng" max={limit}
        segments={[{ value: usage, className: nearlyFull ? 'bg-warning' : 'bg-primary' }]}
      />
    </div>
  );
}
