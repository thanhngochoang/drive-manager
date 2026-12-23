import {
  ArrowSquareOutIcon, DownloadSimpleIcon, EyeIcon, FileArrowUpIcon, FolderOpenIcon, FolderPlusIcon, FolderSimpleIcon, FoldersIcon, InfoIcon, PencilSimpleIcon, TrashIcon,
} from '@phosphor-icons/react';
import { useOpenInDrive } from '@/components/files';
import { useBusyIds } from '@/components/jobs';
import { useOpenFolder } from '@/components/navigation';
import { useTransfers } from '@/components/transfers';
import { formatCount } from '@/lib/format';
import type { DriveItem } from '@/types/drive';
import { ContextMenuItem, ContextMenuLabel, ContextMenuSeparator } from '@/ui/ContextMenu';
import { useItemActions } from './itemActionsContext';
import { canMerge } from './useMergeFlow';

interface ItemMenuProps {
  items: DriveItem[];
  onMoved?: (ids: string[]) => void;
  /** Không có thì menu không hiện mục xoá */
  onTrash?: (items: DriveItem[]) => void;
}

const icon = { size: 16, 'aria-hidden': true } as const;

/** Menu chuột phải cho một hoặc nhiều mục. */
export function ItemMenu({ items, onMoved, onTrash }: ItemMenuProps) {
  const { move, merge, rename, showInfo } = useItemActions();
  const busy = useBusyIds();
  const { download } = useTransfers();
  const single = items.length === 1 ? items[0] : undefined;
  // Hai nhóm do app tự đặt ra, không phải folder thật để tải hay di chuyển
  const real = items.filter((item) => item.id !== 'root' && item.id !== 'outside');
  const movable = real.filter((item) => item.canMove);
  const trashable = real.filter((item) => item.canTrash);
  return (
    <>
      {single
        ? <SingleItems item={single} />
        : <ContextMenuLabel>{formatCount(items.length)} mục đã chọn</ContextMenuLabel>}
      {real.length > 0 && (
        <ContextMenuItem icon={<DownloadSimpleIcon {...icon} />} onSelect={() => { download(real.map((item) => item.id)); }}>
          Tải xuống
        </ContextMenuItem>
      )}
      {movable.length > 0 && (
        <ContextMenuItem icon={<FolderSimpleIcon {...icon} />} onSelect={() => { move(movable, onMoved); }}>Di chuyển…</ContextMenuItem>
      )}
      {canMerge(items) && (
        <ContextMenuItem icon={<FoldersIcon {...icon} />} onSelect={() => { merge(items, onMoved); }}>
          {single ? 'Gộp folder trùng tên…' : `Gộp ${formatCount(items.length)} folder…`}
        </ContextMenuItem>
      )}
      {single && real.length > 0 && !busy.has(single.id) && (
        <ContextMenuItem icon={<PencilSimpleIcon {...icon} />} onSelect={() => { rename(single); }}>Đổi tên…</ContextMenuItem>
      )}
      {single && real.length > 0 && (
        <ContextMenuItem icon={<InfoIcon {...icon} />} onSelect={() => { showInfo(single); }}>Thông tin</ContextMenuItem>
      )}
      {onTrash && trashable.length > 0 && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem icon={<TrashIcon {...icon} />} destructive onSelect={() => { onTrash(trashable); }}>Vào thùng rác</ContextMenuItem>
        </>
      )}
    </>
  );
}

function SingleItems({ item }: { item: DriveItem }) {
  const { preview } = useItemActions();
  const openFolder = useOpenFolder();
  const { upload } = useTransfers();
  const openInDrive = useOpenInDrive();
  return (
    <>
      {item.isFolder
        ? <ContextMenuItem icon={<FolderOpenIcon {...icon} />} onSelect={() => { openFolder(item.id); }}>Mở folder</ContextMenuItem>
        : <ContextMenuItem icon={<EyeIcon {...icon} />} onSelect={() => { preview(item); }}>Xem trước</ContextMenuItem>}
      {item.id !== 'outside' && (
        <ContextMenuItem icon={<ArrowSquareOutIcon {...icon} />} onSelect={() => { openInDrive(item.id); }}>Mở trên Drive</ContextMenuItem>
      )}
      {item.isFolder && item.id !== 'outside' && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem icon={<FileArrowUpIcon {...icon} />} onSelect={() => { upload('files', item.id); }}>Tải file lên đây…</ContextMenuItem>
          <ContextMenuItem icon={<FolderPlusIcon {...icon} />} onSelect={() => { upload('folders', item.id); }}>Tải folder lên đây…</ContextMenuItem>
        </>
      )}
    </>
  );
}
