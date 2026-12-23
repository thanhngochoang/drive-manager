import { createContext, use } from 'react';
import type { DriveItem, MergeTarget } from '@/types/drive';

export interface ItemActions {
  preview: (item: DriveItem) => void;
  showInfo: (item: DriveItem) => void;
  rename: (item: DriveItem) => void;
  /** Một folder thì tìm folder trùng tên, nhiều folder thì gộp đúng các folder đó. onMerged nhận id các folder đã gộp */
  merge: (folders: DriveItem[], onMerged?: (ids: string[]) => void) => void;
  /** Gộp nhiều nhóm một lúc; onConfirmed chạy ngay khi người dùng đồng ý */
  mergeGroups: (targets: MergeTarget[], onConfirmed?: () => void) => void;
  /** onMoved nhận id các mục đã chuyển, để bỏ chúng khỏi lựa chọn */
  move: (items: DriveItem[], onMoved?: (ids: string[]) => void) => void;
}

export const ItemActionsContext = createContext<ItemActions | null>(null);

export function useItemActions(): ItemActions {
  const actions = use(ItemActionsContext);
  if (actions === null) throw new Error('useItemActions cần nằm trong ItemActionsProvider');
  return actions;
}
