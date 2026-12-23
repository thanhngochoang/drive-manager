import { FoldersIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { BulkActionBar } from '@/components/bulk-actions';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback';
import { useItemActions } from '@/components/item-actions';
import { useJobList } from '@/components/jobs';
import { PageHeader } from '@/components/layout';
import { formatCount } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DuplicateGroup } from '@/types/drive';
import { Button } from '@/ui/Button';
import { useDuplicateChoices } from '../hooks/useDuplicateChoices';
import { DuplicateList } from './DuplicateList';
import { SameNameCard } from './SameNameCard';

const NONE: DuplicateGroup[] = [];

interface SameNameFoldersProps {
  /** Nút đổi giữa các kiểu xem của trang */
  switcher: ReactNode;
  onOpenFolder: (folderId: string) => void;
}

export function SameNameFolders({ switcher, onOpenFolder }: SameNameFoldersProps) {
  const service = useDriveService();
  const { data, error, refetch } = useQuery({ queryKey: queryKeys.sameNameFolders, queryFn: () => service.listSameNameFolders() });
  const groups = data ?? NONE;
  const choices = useDuplicateChoices(groups);
  const { mergeGroups } = useItemActions();
  // Hai việc gộp chồng nhau thì việc sau gặp folder đã bị dọn
  const busy = useJobList().some((job) => job.kind === 'merge');
  const extra = groups.reduce((sum, group) => sum + group.files.length - 1, 0);

  const mergeAll = () => {
    mergeGroups(groups.map((group) => ({
      keepId: choices.choiceOf(group).keepId, folderIds: group.files.map((folder) => folder.id),
    })), choices.clear);
  };
  const mergeSelected = () => {
    mergeGroups(choices.selections.map(({ keepId, trashIds }) => ({ keepId, folderIds: [keepId, ...trashIds] })), choices.clear);
  };
  return (
    <>
      <PageHeader
        title="File trùng"
        description={groups.length > 0 && `${formatCount(groups.length)} nhóm folder cùng tên nằm trong cùng một folder, thừa ${formatCount(extra)} folder. Mặc định giữ folder có nhiều mục nhất.`}
        actions={groups.length > 0 && (
          <Button variant="primary" icon={<FoldersIcon size={16} aria-hidden="true" />} loading={busy} onClick={mergeAll}>Tự gộp tất cả</Button>
        )}
      />
      {switcher}
      {error && !data && <ErrorState error={error} onRetry={() => { void refetch(); }} />}
      {!data && !error && <ListSkeleton />}
      {data?.length === 0 && (
        <EmptyState icon={<FoldersIcon size={40} />} title="Không có folder trùng tên" description="Mỗi folder chỉ chứa các folder con khác tên nhau." />
      )}
      {groups.length > 0 && (
        <DuplicateList
          name="same-name" groups={groups}
          renderGroup={(group) => <SameNameCard group={group} choices={choices} busy={busy} onOpenFolder={onOpenFolder} />}
        />
      )}
      <BulkActionBar count={choices.files.length} size={choices.totalSize} onClear={choices.clear}>
        <Button variant="primary" icon={<FoldersIcon size={16} aria-hidden="true" />} disabled={busy} onClick={mergeSelected}>Gộp</Button>
      </BulkActionBar>
    </>
  );
}
