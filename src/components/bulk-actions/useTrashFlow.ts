import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useJobError, useJobs } from '@/components/jobs';
import { formatCount } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { OnProgress } from '@/services/driveService';
import { useDriveService } from '@/services/DriveServiceContext';
import type { BatchResult } from '@/types/drive';
import { useToast } from '@/ui/Toast';
import { useRestore } from './useRestore';

interface TrashRequest {
  ids: string[];
  /** Mặc định là xoá thường; File trùng dùng lệnh riêng có kiểm tra bản giữ lại */
  execute?: (onProgress: OnProgress) => Promise<BatchResult>;
}

interface TrashFlowOptions {
  /** Ngay khi người dùng xác nhận */
  onConfirmed?: () => void;
  onTrashed?: (succeeded: string[]) => void;
}

/** Luồng xoá dùng chung: xem trước, xác nhận, xếp vào hàng đợi, báo kết quả, hoàn tác. */
export function useTrashFlow({ onConfirmed, onTrashed }: TrashFlowOptions = {}) {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  const { queue, reportFailures } = useJobs();
  const restore = useRestore();
  const [request, setRequest] = useState<TrashRequest | null>(null);

  const preview = useMutation({ mutationFn: (ids: string[]) => service.previewTrash(ids) });
  const trash = useMutation({
    mutationFn: ({ ids, execute }: TrashRequest) => queue.add({
      kind: 'trash', itemIds: ids,
      run: (onProgress) => execute?.(onProgress) ?? service.trashItems(ids, onProgress),
    }),
    onSuccess: async ({ succeeded, failed }) => {
      reportFailures('trash', failed);
      onTrashed?.(succeeded);
      if (succeeded.length > 0) {
        toast({
          tone: 'success', title: `Đã chuyển ${formatCount(succeeded.length)} mục vào thùng rác`,
          description: 'Thùng rác vẫn chiếm dung lượng cho đến khi bạn dọn sạch.',
          action: { label: 'Hoàn tác', onClick: () => { restore.mutate(succeeded); } },
        });
      }
      await client.invalidateQueries({ queryKey: queryKeys.drive });
    },
    onError: useJobError(),
  });

  return {
    open: request !== null,
    preview: preview.data ?? null,
    error: preview.error,
    request: (next: TrashRequest) => {
      setRequest(next);
      preview.mutate(next.ids);
    },
    confirm: () => {
      if (!request || !preview.data) return;
      // Rust đã bỏ các mục nằm trong folder cũng được chọn
      trash.mutate({ ...request, ids: preview.data.items.map((item) => item.id) });
      setRequest(null);
      onConfirmed?.();
    },
    cancel: () => { setRequest(null); },
  };
}

export type TrashFlow = ReturnType<typeof useTrashFlow>;
