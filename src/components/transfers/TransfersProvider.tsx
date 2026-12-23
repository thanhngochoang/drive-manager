import { useMutation } from '@tanstack/react-query';
import { useMemo, type ReactNode } from 'react';
import { FolderPickerDialog } from '@/components/folder-picker';
import { formatCount } from '@/lib/format';
import { useDriveService } from '@/services/DriveServiceContext';
import { useErrorToast, useToast } from '@/ui/Toast';
import { ConflictChoice } from './ConflictChoice';
import { DropOverlay } from './DropOverlay';
import { TransfersContext } from './transfersContext';
import { useTransferList } from './useTransferList';
import { useUploadFlow } from './useUploadFlow';

export function TransfersProvider({ children }: { children: ReactNode }) {
  const service = useDriveService();
  const toast = useToast();
  const list = useTransferList();
  const { pending, pick, start, cancel, dragCount, policy, setPolicy } = useUploadFlow();
  const { mutate: download } = useMutation({
    mutationFn: (ids: string[]) => service.downloadItems(ids),
    onSuccess: (skipped) => {
      if (skipped === 0) return;
      toast({
        tone: 'info', title: `Bỏ qua ${formatCount(skipped)} mục trùng`,
        description: 'Các mục này đang tải hoặc đã có trong thư mục tải về.',
      });
    },
    onError: useErrorToast(),
  });
  const value = useMemo(() => ({
    list,
    download: (ids: string[]) => { download(ids); },
    upload: (kind: 'files' | 'folders', folderId?: string) => { pick({ kind, folderId }); },
  }), [list, download, pick]);
  return (
    <TransfersContext value={value}>
      {children}
      {dragCount > 0 && <DropOverlay count={dragCount} />}
      {pending && (
        <FolderPickerDialog
          key={pending.draft.id}
          title={`Tải ${formatCount(pending.draft.names.length)} mục lên đâu?`}
          description={pending.draft.names.slice(0, 3).join(', ') + (pending.draft.names.length > 3 ? '…' : '')}
          confirmLabel="Tải lên đây" startId={pending.folderId}
          notice={<ConflictChoice value={policy} onChange={setPolicy} />}
          pending={start.isPending} error={start.error}
          onConfirm={(folderId) => { start.mutate({ draft: pending.draft, folderId }); }}
          onClose={cancel}
        />
      )}
    </TransfersContext>
  );
}
