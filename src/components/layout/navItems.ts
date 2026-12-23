import {
  CopyIcon, FileIcon, FolderIcon, FoldersIcon, SquaresFourIcon, TrashIcon, type Icon,
} from '@phosphor-icons/react';
import type { PageId } from '@/components/navigation';

export const NAV_ITEMS: { page: PageId; label: string; icon: Icon }[] = [
  { page: 'overview', label: 'Tổng quan', icon: SquaresFourIcon },
  { page: 'large-files', label: 'File nặng', icon: FileIcon },
  { page: 'folders', label: 'Folder', icon: FoldersIcon },
  { page: 'large-folders', label: 'Folder nặng', icon: FolderIcon },
  { page: 'duplicates', label: 'File trùng', icon: CopyIcon },
  { page: 'trash', label: 'Thùng rác', icon: TrashIcon },
];
