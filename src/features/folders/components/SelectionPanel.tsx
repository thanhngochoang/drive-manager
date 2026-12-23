import { EyeIcon, FolderOpenIcon, FolderSimpleIcon } from '@phosphor-icons/react';
import { TrashButton } from '@/components/bulk-actions';
import { OpenInDriveButton } from '@/components/files';
import { useItemActions } from '@/components/item-actions';
import type { DriveItem } from '@/types/drive';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';

interface SelectionPanelProps {
  item: DriveItem;
  /** Folder đang xem, đã mở sẵn nên không cần nút mở */
  viewedId: string;
  onOpenFolder: (folderId: string) => void;
  onTrash: () => void;
}

/** Thao tác với ô đang chọn trong sơ đồ; vị trí của ô hiện ở breadcrumb phía trên. */
export function SelectionPanel({ item, viewedId, onOpenFolder, onTrash }: SelectionPanelProps) {
  const { preview, move } = useItemActions();
  const folderId = item.isFolder ? item.id : item.path.at(-1)?.id ?? 'root';
  return (
    <div className="flex h-9 shrink-0 items-center gap-2">
      <p className="min-w-0 flex-1 truncate font-medium" title={item.name}>{item.name}</p>
      {item.id !== 'outside' && <OpenInDriveButton id={item.id} name={item.name} />}
      {!item.isFolder && <IconButton label={`Xem trước ${item.name}`} icon={<EyeIcon size={18} />} onClick={() => { preview(item); }} />}
      {item.canMove && (
        <Button icon={<FolderSimpleIcon size={16} aria-hidden="true" />} onClick={() => { move([item]); }}>Di chuyển</Button>
      )}
      {folderId !== viewedId && <Button icon={<FolderOpenIcon size={16} aria-hidden="true" />} onClick={() => { onOpenFolder(folderId); }}>
        {item.isFolder ? 'Mở folder' : 'Mở folder chứa file'}
      </Button>}
      {item.canTrash && <TrashButton onClick={onTrash} />}
    </div>
  );
}
