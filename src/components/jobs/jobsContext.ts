import { createContext, use, useCallback, useMemo, useSyncExternalStore } from 'react';
import type { FailedItem } from '@/types/drive';
import { useErrorToast } from '@/ui/Toast';
import { JobCancelled, type JobKind, type JobQueue } from './jobQueue';

interface Jobs {
  queue: JobQueue;
  /** Hiện danh sách mục lỗi, kể cả khi người dùng đã sang trang khác */
  reportFailures: (kind: JobKind, items: FailedItem[]) => void;
}

export const JobsContext = createContext<Jobs | null>(null);

export function useJobs(): Jobs {
  const jobs = use(JobsContext);
  if (jobs === null) throw new Error('useJobs cần nằm trong JobsProvider');
  return jobs;
}

export function useJobList() {
  const { queue } = useJobs();
  return useSyncExternalStore(queue.subscribe, queue.snapshot);
}

/** Id các mục đang chờ hoặc đang được xử lý. Chỉ đổi khi có việc mới hoặc xong việc, không đổi theo tiến độ. */
export function useBusyIds(): ReadonlySet<string> {
  const { queue } = useJobs();
  const key = useSyncExternalStore(queue.subscribe, () => queue.snapshot().map((job) => job.id).join());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => new Set(queue.snapshot().flatMap((job) => job.itemIds)), [queue, key]);
}

/** Báo lỗi của một việc; người dùng tự bỏ việc thì không báo. */
export function useJobError() {
  const onError = useErrorToast();
  return useCallback((error: unknown) => { if (!(error instanceof JobCancelled)) onError(error); }, [onError]);
}
