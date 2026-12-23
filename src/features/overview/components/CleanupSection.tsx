import { CopyIcon, FileIcon, TrashIcon } from '@phosphor-icons/react';
import { useNavigation } from '@/components/navigation';
import { formatCount, MB } from '@/lib/format';
import type { Overview } from '@/types/drive';
import { CleanupCard } from './CleanupCard';

export function CleanupSection({ overview }: { overview: Overview }) {
  const { navigate } = useNavigation();
  return (
    <section aria-labelledby="cleanup" className="flex flex-col gap-3">
      <h2 id="cleanup" className="text-base font-semibold">Có thể dọn</h2>
      <div className="grid grid-cols-3 gap-4">
        <CleanupCard
          icon={CopyIcon} title="File trùng" size={overview.duplicateReclaimable}
          detail={overview.duplicateGroups === 0 ? 'Không có file trùng' : `${formatCount(overview.duplicateGroups)} nhóm giống hệt nội dung`}
          onOpen={() => { navigate({ page: 'duplicates' }); }}
        />
        <CleanupCard
          icon={TrashIcon} title="Thùng rác" size={overview.quota.trashUsage}
          detail={overview.trashCount === 0 ? 'Thùng rác trống' : `${formatCount(overview.trashCount)} mục vẫn chiếm chỗ`}
          onOpen={() => { navigate({ page: 'trash' }); }}
        />
        <CleanupCard
          icon={FileIcon} title="File nặng" size={overview.largeFileSize}
          detail={`${formatCount(overview.largeFileCount)} file từ 100 MB`}
          onOpen={() => { navigate({ page: 'large-files', minSize: 100 * MB }); }}
        />
      </div>
    </section>
  );
}
