import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { GB, MB } from '@/lib/format';
import type { FileCategory } from '@/types/drive';
import { Input } from '@/ui/Input';
import { Select, type SelectOption } from '@/ui/Select';
import type { FileFilterState } from '../hooks/useFileFilter';

const CATEGORIES: SelectOption<FileCategory>[] = [
  { value: 'all', label: 'Mọi loại' },
  { value: 'video', label: 'Video' },
  { value: 'image', label: 'Ảnh' },
  { value: 'audio', label: 'Âm thanh' },
  { value: 'document', label: 'Tài liệu' },
  { value: 'archive', label: 'File nén' },
  { value: 'other', label: 'Khác' },
];
const SIZES: SelectOption<string>[] = [
  { value: '0', label: 'Mọi dung lượng' },
  { value: String(10 * MB), label: 'Từ 10 MB' },
  { value: String(100 * MB), label: 'Từ 100 MB' },
  { value: String(500 * MB), label: 'Từ 500 MB' },
  { value: String(GB), label: 'Từ 1 GB' },
];

export function FileFilterBar({ state }: { state: FileFilterState }) {
  return (
    <div role="search" className="flex shrink-0 items-center gap-2">
      <Input
        type="search" label="Tìm theo tên" placeholder="Tìm theo tên" className="min-w-0 flex-1"
        icon={<MagnifyingGlassIcon size={16} aria-hidden="true" />}
        value={state.search} onChange={(event) => { state.setSearch(event.target.value); }}
      />
      <Select label="Loại file" value={state.category} options={CATEGORIES} onChange={state.setCategory} />
      <Select
        label="Dung lượng tối thiểu" value={String(state.minSize)} options={SIZES}
        onChange={(value) => { state.setMinSize(Number(value)); }}
      />
    </div>
  );
}
