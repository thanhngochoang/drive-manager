import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef, type ReactNode } from 'react';
import { useScrollMemory } from '@/components/navigation';
import { cn } from '@/lib/cn';
import { ContextMenu } from '@/ui/ContextMenu';
import { SelectAllCheckbox, SelectionCheckbox } from './SelectionCheckbox';
import { SortableHeader } from './SortableHeader';
import type { Column, RowSelection, SortState } from './types';

interface DataTableProps<Row, Key extends string> {
  label: string;
  rows: Row[];
  columns: Column<Row, Key>[];
  getRowId: (row: Row) => string;
  /** Tổng số hàng, gồm cả phần chưa tải */
  total: number;
  rowHeight?: number;
  sort?: SortState<Key>;
  onSortChange?: (sort: SortState<Key>) => void;
  selection?: RowSelection<Row>;
  onEndReached?: () => void;
  /** Nội dung khác (ví dụ kết quả tìm) thì nhớ vị trí cuộn riêng */
  scope?: string;
  /** Menu khi bấm chuột phải vào hàng */
  rowMenu?: (row: Row) => ReactNode;
}

const OVERSCAN = 8;

/** Bảng ảo: chỉ vẽ các hàng đang thấy. Lọc và sắp xếp do Rust làm. */
export function DataTable<Row, Key extends string = string>({
  label, rows, columns, getRowId, total, rowHeight = 56, sort, onSortChange, selection, onEndReached, scope = '', rowMenu,
}: DataTableProps<Row, Key>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { initialOffset, onScroll } = useScrollMemory(['table', sort?.key, sort?.descending, scope].join(':'));
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    getItemKey: (index) => { const row = rows[index]; return row === undefined ? index : getRowId(row); },
    overscan: OVERSCAN,
    initialOffset,
  });
  const visible = virtualizer.getVirtualItems();
  const lastIndex = visible.at(-1)?.index ?? 0;

  useEffect(() => {
    if (rows.length < total && lastIndex >= rows.length - OVERSCAN) onEndReached?.();
  }, [lastIndex, rows.length, total, onEndReached]);

  const gridTemplateColumns = [...(selection ? ['24px'] : []), ...columns.map((column) => column.width)].join(' ');
  return (
    <div ref={scrollRef} onScroll={onScroll} role="table" aria-label={label} aria-rowcount={total + 1} className="min-h-0 flex-1 overflow-y-auto rounded-card">
      <div role="rowgroup" className="sticky top-0 z-10 rounded-t-card border-b border-border bg-card">
        <div
          role="row" aria-rowindex={1} style={{ gridTemplateColumns }}
          className="grid h-10 items-center gap-4 px-4 text-xs font-medium text-muted-foreground"
        >
          {selection && <div role="columnheader" className="flex items-center"><SelectAllCheckbox rows={rows} selection={selection} /></div>}
          {columns.map((column) => (
            <SortableHeader key={column.id} column={column} sort={sort} onSortChange={onSortChange} />
          ))}
        </div>
      </div>
      <div role="rowgroup" className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {visible.map(({ index, key, start }) => {
          const row = rows[index];
          if (row === undefined) return null;
          const element = (
            <div
              key={key} role="row" aria-rowindex={index + 2}
              style={{ gridTemplateColumns, height: rowHeight, transform: `translateY(${String(start)}px)` }}
              className={cn(
                'absolute inset-x-0 top-0 grid items-center gap-4 border-b border-border px-4',
                selection?.isSelected(row) === true ? 'bg-selected' : 'hover:bg-hover',
              )}
            >
              {selection && <div role="cell"><SelectionCheckbox row={row} selection={selection} /></div>}
              {columns.map((column) => (
                <div key={column.id} role="cell" className={cn('min-w-0', column.align === 'end' && 'flex justify-end')}>
                  {column.render(row)}
                </div>
              ))}
            </div>
          );
          const menu = rowMenu?.(row);
          return menu ? <ContextMenu key={key} menu={menu}>{element}</ContextMenu> : element;
        })}
      </div>
    </div>
  );
}
