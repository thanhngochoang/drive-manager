import type { SortState } from '@/components/data-table';
import { useRemembered } from '@/components/navigation';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import type { FileCategory, SortKey } from '@/types/drive';

export function useFileFilter(initialMinSize: number) {
  const [search, setSearch] = useRemembered('search', '');
  const [category, setCategory] = useRemembered<FileCategory>('category', 'all');
  const [minSize, setMinSize] = useRemembered('minSize', initialMinSize);
  const [sort, setSort] = useRemembered<SortState<SortKey>>('sort', { key: 'size', descending: true });
  const debouncedSearch = useDebouncedValue(search.trim());
  return {
    search, setSearch, category, setCategory, minSize, setMinSize, sort, setSort,
    active: debouncedSearch !== '' || category !== 'all' || minSize > 0,
    reset: () => { setSearch(''); setCategory('all'); setMinSize(0); },
    filter: { search: debouncedSearch, category, minSize, sortBy: sort.key, descending: sort.descending },
  };
}

export type FileFilterState = ReturnType<typeof useFileFilter>;
