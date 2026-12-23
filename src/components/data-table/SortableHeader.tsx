import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/cn';
import type { Column, SortState } from './types';

interface SortableHeaderProps<Row, Key extends string> {
  column: Column<Row, Key>;
  sort?: SortState<Key>;
  onSortChange?: (sort: SortState<Key>) => void;
}

export function SortableHeader<Row, Key extends string>({ column, sort, onSortChange }: SortableHeaderProps<Row, Key>) {
  const { sortKey } = column;
  const justify = column.align === 'end' ? 'justify-end' : 'justify-start';
  if (sortKey === undefined || onSortChange === undefined) {
    return <div role="columnheader" className={cn('flex min-w-0', justify)}>{column.header}</div>;
  }
  const active = sort?.key === sortKey;
  const Arrow = sort?.descending === true ? ArrowDownIcon : ArrowUpIcon;
  return (
    <div
      role="columnheader"
      aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
      className={cn('flex min-w-0', justify)}
    >
      <button
        type="button"
        className={cn('inline-flex items-center gap-1 rounded hover:text-foreground', active && 'text-foreground')}
        onClick={() => {
          // Lần đầu chọn cột: tên từ A đến Z, còn lại từ lớn đến nhỏ
          onSortChange({ key: sortKey, descending: active ? !sort.descending : sortKey !== 'name' });
        }}
      >
        {column.header}
        {active && <Arrow size={12} weight="bold" aria-hidden="true" />}
      </button>
    </div>
  );
}
