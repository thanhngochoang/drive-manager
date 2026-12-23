import type { ReactNode } from 'react';

export interface Column<Row, Key extends string = string> {
  id: string;
  header: string;
  /** Giá trị cho grid-template-columns, ví dụ "minmax(0,1fr)" hoặc "104px" */
  width: string;
  align?: 'start' | 'end';
  sortKey?: Key;
  render: (row: Row) => ReactNode;
}

export interface SortState<Key extends string = string> {
  key: Key;
  descending: boolean;
}

export interface RowSelection<Row> {
  isSelected: (row: Row) => boolean;
  isDisabled: (row: Row) => boolean;
  labelOf: (row: Row) => string;
  onToggle: (row: Row) => void;
  onToggleAll: (rows: Row[]) => void;
}
