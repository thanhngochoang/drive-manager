import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useJobError, useJobs } from '@/components/jobs';
import { formatCount } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, MergeTarget } from '@/types/drive';
import { useToast } from '@/ui/Toast';

interface MergeRequest {
  targets: MergeTarget[];
  /** Các folder để chọn giữ lại cái nào; trống khi gộp nhiều nhóm một lúc */
  folders: DriveItem[];
  onConfirmed?: () => void;
  /** Nhận id các folder đã gộp, để bỏ chúng khỏi lựa chọn */
  onMerged?: (ids: string[]) => void;
}

/** Lệnh gộp chỉ dành cho folder thật, không đồng bộ từ máy tính: dọn folder cũ thì file trên máy đó cũng mất. */
export function canMerge(items: DriveItem[]): boolean {
  return items.length > 0 && items.every((item) => (
    item.isFolder && !item.synced && item.id !== 'outside' && (item.id !== 'root' || items.length === 1)
  ));
}

/** Xem trước việc gộp, xác nhận, xếp vào hàng đợi, báo kết quả. */
export function useMergeFlow() {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  const { queue, reportFailures } = useJobs();
  const [request, setRequest] = useState<MergeRequest | null>(null);
  const targets = request?.targets ?? [];
  const folders = request?.folders ?? [];
  const chosenId = folders.length > 1 ? targets[0]?.keepId : undefined;
  const { data, error, isFetching } = useQuery({
    queryKey: queryKeys.mergePreview(targets),
    queryFn: () => service.previewMerge(targets),
    enabled: request !== null, retry: false, gcTime: 0,
    // Đổi folder được giữ thì hộp thoại không nháy; đổi sang việc gộp khác thì không dùng số cũ
    placeholderData: chosenId === undefined ? undefined : keepPreviousData,
  });
  const { mutate: merge } = useMutation({
    mutationFn: (wanted: MergeRequest) => queue.add({
      kind: 'merge', itemIds: wanted.targets.flatMap((target) => target.folderIds),
      run: (onProgress) => service.mergeFolders(wanted.targets, onProgress),
    }),
    onError: useJobError(),
    onSuccess: ({ succeeded, failed }, { targets: [target], folders: choices, onMerged }) => {
      reportFailures('merge', failed);
      onMerged?.(succeeded);
      if (succeeded.length > 0) {
        const kept = choices.length > 1 && choices.find((folder) => folder.id === target?.keepId);
        toast({
          tone: 'success',
          title: kept ? `Đã gộp ${formatCount(succeeded.length)} folder vào ${kept.name}` : `Đã gộp ${formatCount(succeeded.length)} folder trùng tên`,
          description: 'Các folder cũ đã trống nằm trong thùng rác.',
        });
      }
    },
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.drive }),
  });
  const close = () => { setRequest(null); };
  // Chưa chọn thì theo đề nghị của Rust: folder có nhiều mục nhất
  const keepId = chosenId ?? (folders.length > 1 ? data?.groups[0]?.folder.id : undefined);
  return {
    isOpen: request !== null, folders, keepId, preview: data ?? null, error, isFetching,
    open: useCallback((chosen: DriveItem[], onMerged?: (merged: string[]) => void) => {
      setRequest({ folders: chosen, targets: [{ folderIds: chosen.map((folder) => folder.id) }], onMerged });
    }, []),
    openGroups: useCallback((groups: MergeTarget[], onConfirmed?: () => void) => {
      setRequest({ folders: [], targets: groups, onConfirmed });
    }, []),
    keep: (id: string) => {
      setRequest((current) => current && { ...current, targets: current.targets.map((target) => ({ ...target, keepId: id })) });
    },
    confirm: () => {
      if (request) {
        merge(folders.length > 1 ? { ...request, targets: targets.map((target) => ({ ...target, keepId })) } : request);
        request.onConfirmed?.();
      }
      close();
    },
    close,
  };
}

export type MergeFlow = ReturnType<typeof useMergeFlow>;
