import { ConfirmTrashDialog, useSelection, useTrashFlow } from '@/components/bulk-actions';
import { ItemMenu, SelectionActions } from '@/components/item-actions';
import { PageHeader } from '@/components/layout';
import { formatBytes, formatCount } from '@/lib/format';
import type { DriveItem } from '@/types/drive';
import { FileFilterBar } from './components/FileFilterBar';
import { FileTable } from './components/FileTable';
import { useFileFilter } from './hooks/useFileFilter';
import { useLargeFiles } from './hooks/useLargeFiles';

export function LargeFilesPage({ minSize = 0 }: { minSize?: number }) {
  const filter = useFileFilter(minSize);
  const files = useLargeFiles(filter.filter);
  const { search, category, minSize: threshold } = filter.filter;
  const selection = useSelection(JSON.stringify([search, category, threshold]));
  const trash = useTrashFlow({ onTrashed: selection.remove });
  const trashAll = (items: DriveItem[]) => { trash.request({ ids: items.map((item) => item.id) }); };
  return (
    <>
      <PageHeader
        title="File nặng"
        description={files.first && `${formatCount(files.first.total)} file, tổng ${formatBytes(files.first.totalSize)}`}
      />
      <FileFilterBar state={filter} />
      <FileTable
        files={files} filter={filter} selection={selection.table}
        rowMenu={(item) => <ItemMenu items={selection.targets(item)} onMoved={selection.remove} onTrash={trashAll} />}
      />
      <SelectionActions selection={selection} onTrash={trashAll} />
      <ConfirmTrashDialog flow={trash} />
    </>
  );
}
