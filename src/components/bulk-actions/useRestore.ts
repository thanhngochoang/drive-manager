import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useJobError, useJobs } from '@/components/jobs';
import { formatCount } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { BatchResult } from '@/types/drive';
import { useToast } from '@/ui/Toast';

/** Dùng cho cả nút Hoàn tác và màn hình Thùng rác. */
export function useRestore(onRestored?: (result: BatchResult) => void) {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  const { queue, reportFailures } = useJobs();
  return useMutation({
    mutationFn: (ids: string[]) => queue.add({ kind: 'restore', itemIds: ids, run: (onProgress) => service.restoreItems(ids, onProgress) }),
    onSuccess: async (result) => {
      onRestored?.(result);
      reportFailures('restore', result.failed);
      if (result.succeeded.length > 0) {
        toast({ tone: 'success', title: `Đã khôi phục ${formatCount(result.succeeded.length)} mục` });
      }
      await client.invalidateQueries({ queryKey: queryKeys.drive });
    },
    onError: useJobError(),
  });
}
