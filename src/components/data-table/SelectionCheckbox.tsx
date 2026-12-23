import { Checkbox } from '@/ui/Checkbox';
import type { RowSelection } from './types';

export function SelectionCheckbox<Row>({ row, selection }: { row: Row; selection: RowSelection<Row> }) {
  const disabled = selection.isDisabled(row);
  return (
    <div className="flex items-center" title={disabled ? 'Bạn không có quyền xoá mục này' : undefined}>
      <Checkbox
        label={`Chọn ${selection.labelOf(row)}`}
        checked={selection.isSelected(row)}
        disabled={disabled}
        onCheckedChange={() => { selection.onToggle(row); }}
      />
    </div>
  );
}

export function SelectAllCheckbox<Row>({ rows, selection }: { rows: Row[]; selection: RowSelection<Row> }) {
  const selectable = rows.filter((row) => !selection.isDisabled(row));
  const selected = selectable.filter(selection.isSelected).length;
  const all = selectable.length > 0 && selected === selectable.length;
  return (
    <Checkbox
      label="Chọn tất cả mục đang hiện"
      checked={all ? true : selected > 0 && 'indeterminate'}
      disabled={selectable.length === 0}
      onCheckedChange={() => { selection.onToggleAll(selectable); }}
    />
  );
}
