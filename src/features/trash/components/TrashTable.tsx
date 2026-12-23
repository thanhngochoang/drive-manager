import { TrashIcon } from '@phosphor-icons/react';
import { DataTable, type RowSelection } from '@/components/data-table';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback';
import { dateColumn, nameColumn, sizeColumn } from '@/components/files';
import { PreviewMenu, useItemActions } from '@/components/item-actions';
import { useNavigation } from '@/components/navigation';
import type { DriveItem } from '@/types/drive';
import { Card } from '@/ui/Card';
import type { useTrashList } from '../hooks/useTrashList';

interface TrashTableProps {
  list: ReturnType<typeof useTrashList>;
  selection: RowSelection<DriveItem>;
}

export function TrashTable({ list, selection }: TrashTableProps) {
  const { navigate } = useNavigation();
  const { preview } = useItemActions();
  const open = (item: DriveItem) => () => {
    if (item.isFolder) navigate({ page: 'trash', folderId: item.id });
    else preview(item);
  };
  const { query, first, items, loadMore } = list;
  const onOpenFolder = (folderId: string) => { navigate({ page: 'large-folders', folderId }); };
  return (
    <Card className="flex min-h-60 flex-1 flex-col overflow-hidden">
      {query.error && !first && <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />}
      {query.isPending && <ListSkeleton />}
      {first?.total === 0 && (
        <EmptyState icon={<TrashIcon size={40} />} title="Thùng rác trống" description="Mục bạn xoá sẽ nằm ở đây 30 ngày trước khi Google xoá hẳn." />
      )}
      {first !== undefined && first.total > 0 && (
        <DataTable
          label="Thùng rác" rows={items} total={first.total} getRowId={(item) => item.id}
          columns={[nameColumn({ onOpenFolder, onOpen: open }), sizeColumn, dateColumn]}
          // Mọi mục trong thùng rác đều thuộc người dùng nên đều khôi phục được
          selection={{ ...selection, isDisabled: () => false }} onEndReached={loadMore}
          rowMenu={(item) => <PreviewMenu item={item} />}
        />
      )}
    </Card>
  );
}
