import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useJobError, useJobs } from '@/components/jobs';
import { formatCount } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, FailedItem } from '@/types/drive';
import { useToast } from '@/ui/Toast';

interface MoveRequest {
  items: DriveItem[];
  onMoved?: (ids: string[]) => void;
}

interface Destination {
  folderId: string;
  folderName: string;
}

export const isOutside = (item: DriveItem) => item.path[0]?.id === 'outside';

const parentOf = (item: DriveItem) => item.path.at(-1)?.id ?? 'root';

/** Chọn nơi đến, xếp vào hàng đợi, báo kết quả, hoàn tác. */
export function useMoveFlow() {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  const onError = useJobError();
  const { queue, reportFailures } = useJobs();
  const [request, setRequest] = useState<MoveRequest | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: queryKeys.drive });

  const { mutate: undo } = useMutation({
    mutationFn: (items: DriveItem[]) => queue.add({
      kind: 'move', itemIds: items.map((item) => item.id),
      run: async (onProgress) => {
        const failed: FailedItem[] = [];
        let done = 0;
        for (const parent of new Set(items.map(parentOf))) {
          const ids = items.filter((item) => parentOf(item) === parent).map((item) => item.id);
          const earlier = { done, failed: failed.length };
          const result = await service.moveItems(ids, parent, (progress) => {
            onProgress({ done: earlier.done + progress.done, failed: earlier.failed + progress.failed, total: items.length });
          });
          failed.push(...result.failed);
          done += result.succeeded.length;
        }
        return failed;
      },
    }),
    onSuccess: (failed) => {
      reportFailures('move', failed);
      if (failed.length === 0) toast({ tone: 'success', title: 'Đã chuyển về chỗ cũ' });
    },
    onError,
    onSettled: refresh,
  });
  const { mutate: move } = useMutation({
    mutationFn: ({ items, folderId }: MoveRequest & Destination) => {
      const itemIds = items.map((item) => item.id);
      return queue.add({ kind: 'move', itemIds, run: (onProgress) => service.moveItems(itemIds, folderId, onProgress) });
    },
    onError,
    onSuccess: async ({ succeeded, failed, leftBehind }, { items, folderName, onMoved }) => {
      reportFailures('move', failed);
      onMoved?.(succeeded);
      const moved = items.filter((item) => succeeded.includes(item.id));
      if (moved.length > 0) {
        toast({
          tone: 'success', title: `Đã chuyển ${formatCount(moved.length)} mục vào ${folderName}`,
          description: leftBehind.length > 0
            ? 'Google không cho rút folder ra, nên app đã chuyển các mục bên trong sang folder cùng tên ở nơi đến. Folder cũ vẫn ở chỗ cũ.'
            : undefined,
          // Không thể đưa mục về folder của người khác
          action: moved.some(isOutside) ? undefined : { label: 'Hoàn tác', onClick: () => { undo(moved); } },
        });
      }
      await refresh();
    },
  });
  return {
    items: request?.items ?? null,
    open: useCallback((items: DriveItem[], onMoved?: (ids: string[]) => void) => { setRequest({ items, onMoved }); }, []),
    confirm: (folderId: string, folderName: string) => {
      if (request) move({ ...request, folderId, folderName });
      setRequest(null);
    },
    cancel: () => { setRequest(null); },
  };
}

export type MoveFlow = ReturnType<typeof useMoveFlow>;
