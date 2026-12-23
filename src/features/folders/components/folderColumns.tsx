import type { Column } from '@/components/data-table';
import { formatPercent } from '@/lib/format';
import type { DriveItem, SortKey } from '@/types/drive';
import { ProgressBar } from '@/ui/ProgressBar';

/** Phần dung lượng của mục so với folder đang xem. */
export const shareColumn = (folderSize: number): Column<DriveItem, SortKey> => ({
  id: 'share', header: 'Tỉ lệ', width: '56px',
  render: (item) => (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground tabular-nums">
        {formatPercent(folderSize > 0 ? item.size / folderSize : 0)}
      </span>
      <ProgressBar label={`Tỉ lệ của ${item.name}`} max={folderSize} segments={[{ value: item.size, className: 'bg-primary' }]} />
    </div>
  ),
});
