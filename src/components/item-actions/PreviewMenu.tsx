import { EyeIcon, InfoIcon } from '@phosphor-icons/react';
import type { DriveItem } from '@/types/drive';
import { ContextMenuItem } from '@/ui/ContextMenu';
import { useItemActions } from './itemActionsContext';

/** Menu cho mục trong thùng rác, nơi chỉ xem được. */
export function PreviewMenu({ item }: { item: DriveItem }) {
  const { preview, showInfo } = useItemActions();
  return (
    <>
      {!item.isFolder && (
        <ContextMenuItem icon={<EyeIcon size={16} aria-hidden="true" />} onSelect={() => { preview(item); }}>Xem trước</ContextMenuItem>
      )}
      <ContextMenuItem icon={<InfoIcon size={16} aria-hidden="true" />} onSelect={() => { showInfo(item); }}>Thông tin</ContextMenuItem>
    </>
  );
}
