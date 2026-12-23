import { useState } from 'react';
import type { ItemSort } from '@/types/drive';

export type FolderLayout = 'list' | 'grid' | 'tree';

export const ORDERS = [
  { value: 'size-desc', label: 'Nặng nhất trước', sort: { key: 'size', descending: true } },
  { value: 'size-asc', label: 'Nhẹ nhất trước', sort: { key: 'size', descending: false } },
  { value: 'name-asc', label: 'Tên A đến Z', sort: { key: 'name', descending: false } },
  { value: 'name-desc', label: 'Tên Z đến A', sort: { key: 'name', descending: true } },
  { value: 'date-desc', label: 'Mới sửa trước', sort: { key: 'modifiedTime', descending: true } },
  { value: 'date-asc', label: 'Sửa lâu nhất trước', sort: { key: 'modifiedTime', descending: false } },
] as const satisfies readonly { value: string; label: string; sort: ItemSort }[];
export type FolderOrder = (typeof ORDERS)[number]['value'];

export type FolderPage = 'folders' | 'large-folders';

const LIST_LAYOUTS: { value: FolderLayout; label: string }[] = [{ value: 'list', label: 'Danh sách' }, { value: 'grid', label: 'Lưới' }];
const LAYOUTS: Record<FolderPage, typeof LIST_LAYOUTS> = {
  folders: [...LIST_LAYOUTS, { value: 'tree', label: 'Sơ đồ' }],
  'large-folders': LIST_LAYOUTS,
};
const DEFAULT_ORDER: Record<FolderPage, FolderOrder> = { folders: 'name-asc', 'large-folders': 'size-desc' };

/** Giá trị lạ trong bộ nhớ thì dùng giá trị mặc định. */
function useStored<Value extends string>(name: string, options: readonly { value: Value }[], fallback: Value) {
  const key = `drive-manager.${name}`;
  const [value, setValue] = useState(() => {
    const stored = localStorage.getItem(key);
    return options.find((option) => option.value === stored)?.value ?? fallback;
  });
  const change = (next: Value) => {
    localStorage.setItem(key, next);
    setValue(next);
  };
  return [value, change] as const;
}

/** Nhớ cho lần mở app sau. Kiểu xem dùng chung, còn thứ tự thì mỗi trang nhớ riêng. */
export function useFolderView(page: FolderPage) {
  const [layout, setLayout] = useStored<FolderLayout>('folder-layout', LAYOUTS[page], 'list');
  const [order, setOrder] = useStored<FolderOrder>(`order.${page}`, ORDERS, DEFAULT_ORDER[page]);
  const { sort } = ORDERS.find((option) => option.value === order) ?? ORDERS[0];
  const setSort = ({ key, descending }: ItemSort) => {
    const match = ORDERS.find((option) => option.sort.key === key && option.sort.descending === descending);
    if (match) setOrder(match.value);
  };
  return { layouts: LAYOUTS[page], layout, setLayout, order, setOrder, sort, setSort };
}

export type FolderViewState = ReturnType<typeof useFolderView>;
