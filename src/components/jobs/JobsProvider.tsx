import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FailedItemsDialog } from '@/components/feedback';
import { formatCount } from '@/lib/format';
import type { FailedItem } from '@/types/drive';
import { JobQueue, type JobKind } from './jobQueue';
import { JobsContext } from './jobsContext';

const FAILED: Record<JobKind, string> = { move: 'chưa chuyển được', merge: 'chưa gộp được', trash: 'chưa xoá được', restore: 'chưa khôi phục được' };

export function JobsProvider({ children }: { children: ReactNode }) {
  const [queue] = useState(() => new JobQueue());
  const [failures, setFailures] = useState<{ kind: JobKind; items: FailedItem[] }[]>([]);
  // Đăng xuất thì bỏ các việc chưa chạy
  useEffect(() => queue.cancelWaiting, [queue]);
  const reportFailures = useCallback((kind: JobKind, items: FailedItem[]) => {
    if (items.length > 0) setFailures((current) => [...current, { kind, items }]);
  }, []);
  const value = useMemo(() => ({ queue, reportFailures }), [queue, reportFailures]);
  const [shown] = failures;
  return (
    <JobsContext value={value}>
      {children}
      {shown && (
        <FailedItemsDialog
          items={shown.items} title={`${formatCount(shown.items.length)} mục ${FAILED[shown.kind]}`}
          onClose={() => { setFailures((current) => current.slice(1)); }}
        />
      )}
    </JobsContext>
  );
}
