import { UsersIcon } from '@phosphor-icons/react';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import type { DriveItem } from '@/types/drive';
import { Badge } from '@/ui/Badge';
import { FileIcon } from './FileIcon';

interface FileNameCellProps {
  item: DriveItem;
  /** Có thì tên thành nút, ví dụ để đi vào folder */
  onOpen?: () => void;
  /** Có thì hiện vị trí của mục */
  onOpenFolder?: (folderId: string) => void;
  detail?: string;
}

export function FileNameCell({ item, onOpen, onOpenFolder, detail }: FileNameCellProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <FileIcon item={item} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          {onOpen === undefined
            ? <span className="truncate font-medium" title={item.name}>{item.name}</span>
            : (
              <button type="button" onClick={onOpen} title={item.name}
                className="truncate rounded font-medium hover:text-primary hover:underline">
                {item.name}
              </button>
            )}
          {item.shared && <Badge icon={<UsersIcon size={12} aria-hidden="true" />}>Đang chia sẻ</Badge>}
        </div>
        {onOpenFolder !== undefined && <PathBreadcrumb segments={item.path} onSelect={onOpenFolder} compact />}
        {detail !== undefined && <span className="block text-xs text-muted-foreground tabular-nums">{detail}</span>}
      </div>
    </div>
  );
}
