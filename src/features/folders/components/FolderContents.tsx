import { FileMagnifyingGlassIcon, FolderOpenIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { DataTable, TileGrid, type RowSelection } from '@/components/data-table';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback';
import { dateColumn, FileTile, nameColumn, openColumn, sizeColumn } from '@/components/files';
import { useItemActions } from '@/components/item-actions';
import { formatCount } from '@/lib/format';
import type { DriveItem } from '@/types/drive';
import { Card } from '@/ui/Card';
import type { useFolderContents } from '../hooks/useFolderContents';
import type { FolderViewState } from '../hooks/useFolderView';
import { shareColumn } from './folderColumns';

const fileCount = (item: DriveItem) => (item.isFolder ? `${formatCount(item.fileCount)} file` : undefined);

interface FolderContentsProps {
  /** Đang tìm thì contents là kết quả ở mọi cấp, nên mỗi mục hiện thêm vị trí */
  search: string;
  view: FolderViewState;
  contents: ReturnType<typeof useFolderContents>;
  selection: RowSelection<DriveItem>;
  onOpenFolder: (folderId: string) => void;
  rowMenu: (item: DriveItem) => ReactNode;
}

export function FolderContents({ search, view, contents, selection, onOpenFolder, rowMenu }: FolderContentsProps) {
  const { layout, order, sort, setSort } = view;
  const { query, first, items, loadMore } = contents;
  const { preview } = useItemActions();
  const open = (item: DriveItem) => () => { if (item.isFolder) onOpenFolder(item.id); else preview(item); };
  const scope = `${order}:${search}`;
  const hasItems = first !== undefined && first.children.total > 0;
  return (
    <Card className="flex min-h-60 flex-1 flex-col overflow-hidden">
      {query.error && !first && <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />}
      {query.isPending && <ListSkeleton />}
      {first?.children.total === 0 && (search === ''
        ? <EmptyState icon={<FolderOpenIcon size={40} />} title="Folder này trống" />
        : <EmptyState icon={<FileMagnifyingGlassIcon size={40} />} title="Không có tên nào khớp" description="Đã tìm trong folder này và mọi folder con." />)}
      {hasItems && layout === 'grid' && (
        <TileGrid
          key={scope} order={scope}
          label={`Nội dung ${first.folder.name}`} rows={items} total={first.children.total}
          getRowId={(item) => item.id} selection={selection} onEndReached={loadMore} rowMenu={rowMenu}
          renderTile={(item) => <FileTile item={item} onOpen={open(item)} />}
        />
      )}
      {hasItems && layout !== 'grid' && (
        <DataTable
          key={scope} scope={search} sort={sort} onSortChange={setSort}
          label={`Nội dung ${first.folder.name}`} rows={items} total={first.children.total}
          getRowId={(item) => item.id}
          columns={[
            ...(search === ''
              ? [nameColumn({ onOpen: open, detail: fileCount }), shareColumn(first.folder.size)]
              : [nameColumn({ onOpen: open, onOpenFolder })]),
            sizeColumn, dateColumn, openColumn,
          ]}
          selection={selection} onEndReached={loadMore} rowMenu={rowMenu}
        />
      )}
    </Card>
  );
}
