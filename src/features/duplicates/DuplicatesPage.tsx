import { CopyIcon } from '@phosphor-icons/react';
import { BulkActionBar, TrashButton, ConfirmTrashDialog, useTrashFlow } from '@/components/bulk-actions';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback';
import { PageHeader } from '@/components/layout';
import { useNavigation, useRemembered } from '@/components/navigation';
import { formatBytes, formatCount } from '@/lib/format';
import { useDriveService } from '@/services/DriveServiceContext';
import { Button } from '@/ui/Button';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { DuplicateGroupCard } from './components/DuplicateGroupCard';
import { DuplicateList } from './components/DuplicateList';
import { FolderPairList } from './components/FolderPairList';
import { SameNameFolders } from './components/SameNameFolders';
import { useDuplicateChoices } from './hooks/useDuplicateChoices';
import { useDuplicates } from './hooks/useDuplicates';
import { useFolderPairs } from './hooks/useFolderPairs';
import { useSelectAllExtras } from './hooks/useSelectAllExtras';

type GroupBy = 'file' | 'folder' | 'same-name';
const GROUPINGS = [
  { value: 'file', label: 'Từng file' }, { value: 'folder', label: 'Cặp folder' }, { value: 'same-name', label: 'Folder trùng tên' },
] as const;

export function DuplicatesPage() {
  const service = useDriveService();
  const { navigate } = useNavigation();
  const duplicates = useDuplicates();
  const { query, first, items: groups, loadMore } = duplicates;
  const choices = useDuplicateChoices(groups);
  const [groupBy, setGroupBy] = useRemembered<GroupBy>('group-by', 'file');
  const pairs = useFolderPairs(duplicates, groupBy === 'folder');
  const openFolder = (folderId: string) => { navigate({ page: 'large-folders', folderId }); };
  const selectAll = useSelectAllExtras(duplicates, choices);
  const trash = useTrashFlow({ onConfirmed: choices.clear });
  const { files, selections } = choices;
  const hasGroups = first !== undefined && first.totalGroups > 0;

  const switcher = <SegmentedControl label="Nhóm theo" value={groupBy} options={GROUPINGS} onChange={setGroupBy} />;
  if (groupBy === 'same-name') return <SameNameFolders switcher={switcher} onOpenFolder={openFolder} />;
  return (
    <>
      <PageHeader
        title="File trùng"
        description={hasGroups && `${formatCount(first.totalGroups)} nhóm giống hệt nội dung, dọn được ${formatBytes(first.reclaimable)}. Mặc định giữ bản có tên ngắn nhất.`}
        actions={hasGroups && (
          <Button variant="primary" loading={selectAll.isPending} onClick={() => { selectAll.mutate(); }}>
            Chọn tất cả bản thừa
          </Button>
        )}
      />
      {switcher}
      {query.error && !first && <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />}
      {query.isPending && <ListSkeleton />}
      {first?.totalGroups === 0 && (
        <EmptyState
          icon={<CopyIcon size={40} />} title="Không có file trùng"
          description="Không so được Google Docs, Sheets và Slides vì Google không cung cấp mã kiểm tra nội dung."
        />
      )}
      {hasGroups && groupBy === 'file' && (
        <DuplicateList
          name="groups" groups={groups} onEndReached={loadMore}
          renderGroup={(group) => <DuplicateGroupCard group={group} choices={choices} onOpenFolder={openFolder} />}
        />
      )}
      {hasGroups && groupBy === 'folder' && !pairs && (
        query.isFetchNextPageError
          ? <ErrorState error={query.error} onRetry={() => { void query.fetchNextPage(); }} />
          : <ListSkeleton />
      )}
      {hasGroups && pairs && <FolderPairList pairs={pairs} choices={choices} onOpenFolder={openFolder} />}
      <BulkActionBar count={files.length} size={choices.totalSize} onClear={choices.clear}>
        <TrashButton onClick={() => {
          trash.request({ ids: files.map((file) => file.id), execute: (onProgress) => service.trashDuplicates(selections, onProgress) });
        }} />
      </BulkActionBar>
      <ConfirmTrashDialog flow={trash} />
    </>
  );
}
