import { ArrowCounterClockwiseIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { BulkActionBar, useRestore, useSelection } from '@/components/bulk-actions';
import { useJobList } from '@/components/jobs';
import { PageHeader, useOverview } from '@/components/layout';
import { formatBytes, formatCount } from '@/lib/format';
import { Button } from '@/ui/Button';
import { EmptyTrashDialog } from './components/EmptyTrashDialog';
import { TrashTable } from './components/TrashTable';
import { useEmptyTrash } from './hooks/useEmptyTrash';
import { useTrashList } from './hooks/useTrashList';

export function TrashPage() {
  const list = useTrashList();
  const { data: overview } = useOverview();
  const selection = useSelection();
  const restore = useRestore(({ succeeded }) => { selection.remove(succeeded); });
  const [confirming, setConfirming] = useState(false);
  const empty = useEmptyTrash(() => { setConfirming(false); selection.clear(); });

  // Đang có việc trong hàng đợi mà dọn sạch thì có thể xoá hẳn cả mục vừa bỏ vào thùng rác
  const working = useJobList().length > 0;
  const count = list.first?.total ?? 0;
  const summary = `${formatCount(count)} mục, ${formatBytes(overview?.quota.trashUsage ?? 0)}`;
  return (
    <>
      <PageHeader
        title="Thùng rác"
        description={list.first && (count === 0 ? 'Không có gì để dọn' : `${summary}, vẫn đang chiếm chỗ`)}
        actions={count > 0 && (
          <Button
            disabled={working} title={working ? 'Đợi các việc đang chạy xong' : undefined}
            variant="destructive" icon={<TrashIcon size={16} aria-hidden="true" />}
            onClick={() => { empty.reset(); setConfirming(true); }}
          >
            Dọn sạch thùng rác
          </Button>
        )}
      />
      <TrashTable list={list} selection={selection.table} />
      <BulkActionBar count={selection.items.length} size={selection.totalSize} onClear={selection.clear}>
        <Button
          variant="primary"
          icon={<ArrowCounterClockwiseIcon size={16} aria-hidden="true" />}
          onClick={() => { restore.mutate(selection.items.map((item) => item.id)); }}
        >
          Khôi phục
        </Button>
      </BulkActionBar>
      {confirming && (
        <EmptyTrashDialog
          summary={summary} pending={empty.isPending} error={empty.error}
          onConfirm={() => { empty.mutate(); }} onClose={() => { setConfirming(false); }}
        />
      )}
    </>
  );
}
