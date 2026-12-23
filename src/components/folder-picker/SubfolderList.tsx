import { CaretRightIcon, FolderIcon, UsersIcon } from '@phosphor-icons/react';
import type { DriveItem } from '@/types/drive';
import { Button } from '@/ui/Button';

interface SubfolderListProps {
  folders: DriveItem[];
  total: number;
  blockedIds: string[];
  onOpen: (folderId: string) => void;
  onMore: () => void;
}

export function SubfolderList({ folders, total, blockedIds, onOpen, onMore }: SubfolderListProps) {
  if (total === 0) return <p className="m-auto p-4 text-muted-foreground">Không có folder con</p>;
  return (
    <ul aria-label="Folder con" className="overflow-y-auto p-1">
      {folders.map(({ id, name, shared }) => (
        <li key={id}>
          <button
            type="button" disabled={blockedIds.includes(id)} onClick={() => { onOpen(id); }}
            className="flex h-10 w-full items-center gap-3 rounded px-2.5 text-left hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FolderIcon size={20} weight="fill" className="shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
            {shared && <UsersIcon size={16} className="shrink-0 text-muted-foreground" aria-label="Đang chia sẻ" />}
            <CaretRightIcon size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </li>
      ))}
      {folders.length < total && <li className="p-1"><Button variant="ghost" className="w-full" onClick={onMore}>Hiện thêm</Button></li>}
    </ul>
  );
}
