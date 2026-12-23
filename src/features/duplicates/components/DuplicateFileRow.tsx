import { CheckIcon } from '@phosphor-icons/react';
import { FileDate, FileNameCell, OpenInDriveButton } from '@/components/files';
import { ItemMenu, useItemActions } from '@/components/item-actions';
import type { DriveItem } from '@/types/drive';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { ContextMenu } from '@/ui/ContextMenu';

interface DuplicateFileRowProps {
  file: DriveItem;
  kept: boolean;
  newest: boolean;
  selected: boolean;
  onKeep: () => void;
  onToggle: () => void;
  onOpenFolder: (folderId: string) => void;
}

export function DuplicateFileRow({ file, kept, newest, selected, onKeep, onToggle, onOpenFolder }: DuplicateFileRowProps) {
  const reason = kept ? 'Bản này được giữ lại' : 'Bạn không có quyền xoá mục này';
  const disabled = kept || !file.canTrash;
  const { preview } = useItemActions();
  return (
    // Không có mục xoá trong menu, để không lỡ xoá hết mọi bản
    <ContextMenu menu={<ItemMenu items={[file]} />}>
      <li className="grid h-14 grid-cols-[24px_minmax(0,1fr)_88px_112px_32px] items-center gap-4 border-t border-border px-4">
        <span title={disabled ? reason : undefined} className="flex">
          <Checkbox label={`Chọn xoá ${file.name}`} checked={selected} disabled={disabled} onCheckedChange={onToggle} />
        </span>
        <FileNameCell item={file} onOpen={() => { preview(file); }} onOpenFolder={onOpenFolder} />
        <span>
          <FileDate iso={file.modifiedTime} />
          {newest && <span className="block text-xs text-muted-foreground">Mới nhất</span>}
        </span>
        <span className="flex justify-center">
          {kept
            ? <Badge tone="success" icon={<CheckIcon size={12} weight="bold" aria-hidden="true" />}>Giữ lại</Badge>
            : <Button variant="ghost" className="px-2" aria-label={`Giữ bản ${file.name}`} onClick={onKeep}>Giữ bản này</Button>}
        </span>
        <OpenInDriveButton id={file.id} name={file.name} />
      </li>
    </ContextMenu>
  );
}
