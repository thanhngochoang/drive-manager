import { useCallback, useMemo, useState } from 'react';
import { useBusyIds } from '@/components/jobs';
import type { RowSelection } from '@/components/data-table';
import type { DriveItem } from '@/types/drive';

export interface ItemSelection {
  items: DriveItem[];
  totalSize: number;
  table: RowSelection<DriveItem>;
  /** Chuột phải vào mục đã chọn thì tác động cả lựa chọn, ngoài ra chỉ mục đó */
  targets: (item: DriveItem) => DriveItem[];
  clear: () => void;
  remove: (ids: string[]) => void;
}

const EMPTY: ReadonlyMap<string, DriveItem> = new Map();

/** scope đổi (lọc, đi vào folder khác) thì bỏ chọn, để không xoá nhầm mục không còn thấy. */
export function useSelection(scope = ''): ItemSelection {
  const [state, setState] = useState({ scope, selected: EMPTY });
  const busy = useBusyIds();
  const selected = useMemo(() => {
    const chosen = state.scope === scope ? state.selected : EMPTY;
    // Mục đang chờ xử lý tạm rời lựa chọn; nếu lỗi thì trở lại
    return new Map([...chosen].filter(([id]) => !busy.has(id)));
  }, [state, scope, busy]);

  const update = useCallback((change: (next: Map<string, DriveItem>) => void) => {
    setState((current) => {
      const next = new Map(current.scope === scope ? current.selected : EMPTY);
      change(next);
      return { scope, selected: next };
    });
  }, [scope]);

  return useMemo(() => {
    const items = [...selected.values()];
    return {
      items,
      totalSize: items.reduce((sum, item) => sum + item.size, 0),
      targets: (item) => (selected.has(item.id) ? items : [item]),
      clear: () => { update((next) => { next.clear(); }); },
      remove: (ids) => { update((next) => { for (const id of ids) next.delete(id); }); },
      table: {
        isSelected: (item) => selected.has(item.id),
        isDisabled: (item) => busy.has(item.id) || (!item.canTrash && !item.canMove),
        labelOf: (item) => item.name,
        onToggle: (item) => {
          update((next) => { if (!next.delete(item.id)) next.set(item.id, item); });
        },
        onToggleAll: (rows) => {
          update((next) => {
            const free = rows.filter((row) => !busy.has(row.id));
            const all = free.every((row) => next.has(row.id));
            for (const row of free) if (all) next.delete(row.id); else next.set(row.id, row);
          });
        },
      },
    };
  }, [selected, busy, update]);
}
