import { FileMagnifyingGlassIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { DataTable, type RowSelection } from '@/components/data-table';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback';
import { dateColumn, nameColumn, openColumn, sizeColumn } from '@/components/files';
import { useItemActions } from '@/components/item-actions';
import { useNavigation } from '@/components/navigation';
import type { DriveItem } from '@/types/drive';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import type { FileFilterState } from '../hooks/useFileFilter';
import type { useLargeFiles } from '../hooks/useLargeFiles';

interface FileTableProps {
  files: ReturnType<typeof useLargeFiles>;
  filter: FileFilterState;
  selection: RowSelection<DriveItem>;
  rowMenu: (item: DriveItem) => ReactNode;
}

export function FileTable({ files, filter, selection, rowMenu }: FileTableProps) {
  const { navigate } = useNavigation();
  const { preview } = useItemActions();
  const { query, first, items, loadMore } = files;
  const onOpenFolder = (folderId: string) => { navigate({ page: 'large-folders', folderId }); };
  return (
    <Card className="flex min-h-60 flex-1 flex-col overflow-hidden">
      {query.error && !first && <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />}
      {query.isPending && <ListSkeleton />}
      {first?.total === 0 && (
        <EmptyState
          icon={<FileMagnifyingGlassIcon size={40} />}
          title={filter.active ? 'Không có file phù hợp' : 'Drive chưa có file nào'}
          action={filter.active && <Button onClick={filter.reset}>Xoá bộ lọc</Button>}
        />
      )}
      {first !== undefined && first.total > 0 && (
        <DataTable
          label="File nặng" rows={items} total={first.total} getRowId={(item) => item.id}
          columns={[nameColumn({ onOpenFolder, onOpen: (item) => () => { preview(item); } }), sizeColumn, dateColumn, openColumn]}
          sort={filter.sort} onSortChange={filter.setSort}
          selection={selection} onEndReached={loadMore} rowMenu={rowMenu}
        />
      )}
    </Card>
  );
}
