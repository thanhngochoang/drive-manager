import { FolderOpenIcon } from '@phosphor-icons/react';
import { DataTable } from '@/components/data-table';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback';
import { dateColumn, nameColumn, sizeColumn } from '@/components/files';
import { PreviewMenu, useItemActions } from '@/components/item-actions';
import { PageHeader } from '@/components/layout';
import { useNavigation } from '@/components/navigation';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import { formatBytes, formatCount } from '@/lib/format';
import type { DriveItem } from '@/types/drive';
import { Card } from '@/ui/Card';
import { useTrashFolder } from './hooks/useTrashFolder';

const TRASH = { id: 'trash', name: 'Thùng rác' };

/** Bên trong một folder đã xoá: chỉ để xem, vì Drive khôi phục cả folder chứ không từng file. */
export function TrashFolderPage({ folderId }: { folderId: string }) {
  const { navigate } = useNavigation();
  const { preview } = useItemActions();
  const { query, first, items, loadMore } = useTrashFolder(folderId);
  const folder = first?.folder;
  const openFolder = (id: string) => { navigate(id === TRASH.id ? { page: 'trash' } : { page: 'trash', folderId: id }); };
  const open = (item: DriveItem) => () => { if (item.isFolder) openFolder(item.id); else preview(item); };
  return (
    <>
      <PageHeader
        title="Thùng rác"
        description={folder && `${formatBytes(folder.size)} trong ${formatCount(folder.fileCount)} file. Muốn lấy lại, hãy khôi phục cả folder.`}
      />
      <div className="flex h-6 shrink-0 items-center">
        {folder && <PathBreadcrumb segments={[TRASH, ...folder.path]} current={folder.name} onSelect={openFolder} maxVisible={4} />}
      </div>
      <Card className="flex min-h-60 flex-1 flex-col overflow-hidden">
        {query.error && !first && <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />}
        {query.isPending && <ListSkeleton />}
        {first?.children.total === 0 && <EmptyState icon={<FolderOpenIcon size={40} />} title="Folder này trống" />}
        {first !== undefined && first.children.total > 0 && (
          <DataTable
            label={`Nội dung ${first.folder.name}`} rows={items} total={first.children.total} getRowId={(item) => item.id}
            columns={[nameColumn({ onOpen: open }), sizeColumn, dateColumn]}
            onEndReached={loadMore} rowMenu={(item) => <PreviewMenu item={item} />}
          />
        )}
      </Card>
    </>
  );
}
