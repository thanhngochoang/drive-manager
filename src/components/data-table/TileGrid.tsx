import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useScrollMemory } from '@/components/navigation';
import { cn } from '@/lib/cn';
import { ContextMenu } from '@/ui/ContextMenu';
import { SelectAllCheckbox, SelectionCheckbox } from './SelectionCheckbox';
import type { RowSelection } from './types';

interface TileGridProps<Row> {
  label: string;
  rows: Row[];
  /** Tổng số mục, gồm cả phần chưa tải */
  total: number;
  getRowId: (row: Row) => string;
  selection: RowSelection<Row>;
  onEndReached: () => void;
  /** Menu khi bấm chuột phải vào ô */
  rowMenu: (row: Row) => ReactNode;
  renderTile: (row: Row) => ReactNode;
  /** Đổi thứ tự thì về đầu danh sách thay vì giữ chỗ đang cuộn */
  order: string;
}

const MIN_WIDTH = 176;
const HEIGHT = 208;
const GAP = 12;
const PADDING = 16;
const OVERSCAN = 2;

/** Lưới ảo: chỉ vẽ các ô đang thấy, nên folder nghìn ảnh cũng chỉ tải ảnh trên màn hình. */
export function TileGrid<Row>({ label, rows, total, getRowId, selection, onEndReached, rowMenu, renderTile, order }: TileGridProps<Row>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(1);
  const { initialOffset, onScroll } = useScrollMemory(`grid:${order}`);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element === null) return undefined;
    const measure = () => {
      setColumns(Math.max(1, Math.floor((element.clientWidth - 2 * PADDING + GAP) / (MIN_WIDTH + GAP))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => { observer.disconnect(); };
  }, []);

  const lines = Math.ceil(rows.length / columns);
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: lines,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => HEIGHT,
    gap: GAP, paddingStart: PADDING, paddingEnd: PADDING,
    overscan: OVERSCAN,
    initialOffset,
  });
  const visible = virtualizer.getVirtualItems();
  const lastLine = visible.at(-1)?.index ?? 0;
  useEffect(() => {
    if (rows.length < total && lastLine >= lines - OVERSCAN) onEndReached();
  }, [lastLine, lines, rows.length, total, onEndReached]);

  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-3 border-b border-border px-4 text-xs font-medium text-muted-foreground">
        <SelectAllCheckbox rows={rows} selection={selection} />
        <span aria-hidden="true">Chọn tất cả mục đang hiện</span>
      </div>
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        <div role="list" aria-label={label} className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {visible.map(({ index: line, start }) => (
            <div
              key={line} role="presentation" className="absolute inset-x-0 top-0 grid"
              style={{
                gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))`, gap: GAP, paddingInline: PADDING,
                height: HEIGHT, transform: `translateY(${String(start)}px)`,
              }}
            >
              {rows.slice(line * columns, (line + 1) * columns).map((row, column) => (
                <ContextMenu key={getRowId(row)} menu={rowMenu(row)}>
                  <div
                    role="listitem" aria-setsize={total} aria-posinset={line * columns + column + 1}
                    className={cn(
                      'relative min-w-0 overflow-hidden rounded-control border',
                      selection.isSelected(row) ? 'border-primary bg-selected' : 'border-border hover:bg-hover',
                    )}
                  >
                    {renderTile(row)}
                    <div className="absolute top-2 left-2 rounded bg-card p-1"><SelectionCheckbox row={row} selection={selection} /></div>
                  </div>
                </ContextMenu>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
