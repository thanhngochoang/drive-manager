import { DownloadSimpleIcon, FolderSimpleIcon, FoldersIcon } from '@phosphor-icons/react';
import { BulkActionBar, TrashButton, type ItemSelection } from '@/components/bulk-actions';
import { useTransfers } from '@/components/transfers';
import type { DriveItem } from '@/types/drive';
import { Button } from '@/ui/Button';
import { useItemActions } from './itemActionsContext';
import { canMerge } from './useMergeFlow';

interface SelectionActionsProps {
  selection: ItemSelection;
  onTrash: (items: DriveItem[]) => void;
}

/** Thanh thao tác cho các mục đã chọn, cùng lệnh với menu chuột phải. */
export function SelectionActions({ selection, onTrash }: SelectionActionsProps) {
  const { items, totalSize, clear, remove } = selection;
  const { move, merge } = useItemActions();
  const { download } = useTransfers();
  const movable = items.filter((item) => item.canMove);
  const trashable = items.filter((item) => item.canTrash);
  return (
    <BulkActionBar count={items.length} size={totalSize} onClear={clear}>
      <Button icon={<DownloadSimpleIcon size={16} aria-hidden="true" />} onClick={() => { download(items.map((item) => item.id)); }}>
        Tải xuống
      </Button>
      <Button icon={<FolderSimpleIcon size={16} aria-hidden="true" />} disabled={movable.length === 0} onClick={() => { move(movable, remove); }}>
        Di chuyển
      </Button>
      {items.length > 1 && canMerge(items) && (
        <Button icon={<FoldersIcon size={16} aria-hidden="true" />} onClick={() => { merge(items, remove); }}>Gộp</Button>
      )}
      <TrashButton disabled={trashable.length === 0} onClick={() => { onTrash(trashable); }} />
    </BulkActionBar>
  );
}
