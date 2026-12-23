import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { errorText, toAppError } from '@/lib/errors';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { ScanProgress } from '@/types/drive';
import { useToast } from '@/ui/Toast';
import { ScanContext } from './scanContext';

const SCAN_KEY = ['scan'];

export function ScanProvider({ children }: { children: ReactNode }) {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  const [progress, setProgress] = useState<ScanProgress | null>(null);

  const { mutate, isPending, isIdle, error } = useMutation({
    mutationKey: SCAN_KEY,
    mutationFn: (full: boolean) => service.startScan(full, setProgress),
    onMutate: () => { setProgress(null); },
    onSuccess: async (overview) => {
      client.setQueryData(queryKeys.overview, overview);
      await client.invalidateQueries({
        queryKey: queryKeys.drive,
        predicate: (query) => query.queryKey[1] !== 'overview',
      });
    },
    onError: (scanError) => {
      // Lần quét đầu báo lỗi ngay trên màn hình quét; quét lại thì vẫn giữ kết quả cũ.
      if (toAppError(scanError).code === 'ScanCancelled') return;
      if (!client.getQueryData(queryKeys.overview)) return;
      const { title, help } = errorText(scanError);
      toast({ tone: 'error', title, description: `${help} Kết quả quét trước vẫn được giữ.` });
    },
  });

  // Hỏi thẳng cache để hai lần gọi liền nhau không quét hai lần
  const start = useCallback((full: boolean) => {
    if (client.isMutating({ mutationKey: SCAN_KEY }) === 0) mutate(full);
  }, [client, mutate]);

  const value = useMemo(() => ({
    running: isPending,
    idle: isIdle,
    progress,
    error: error === null ? null : toAppError(error),
    start: () => { start(false); },
    startFull: () => { start(true); },
    cancel: () => { void service.cancelScan(); },
  }), [isPending, isIdle, progress, error, start, service]);
  return <ScanContext value={value}>{children}</ScanContext>;
}
