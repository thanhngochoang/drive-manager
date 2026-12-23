import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigation } from '@/components/navigation';
import { useDriveService } from '@/services/DriveServiceContext';
import type { ConflictPolicy, UploadDraft } from '@/types/drive';
import { useErrorToast } from '@/ui/Toast';

interface PendingUpload {
  draft: UploadDraft;
  folderId: string;
}

/** Chọn hoặc kéo thả file, rồi hỏi nơi lưu, rồi bắt đầu tải lên. */
export function useUploadFlow() {
  const service = useDriveService();
  const { route } = useNavigation();
  const onError = useErrorToast();
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [policy, setPolicy] = useState<ConflictPolicy>('keepNewer');
  const [dragCount, setDragCount] = useState(0);
  const viewed = route.page === 'large-folders' || route.page === 'folders' ? route.folderId ?? 'root' : 'root';
  const defaultFolder = viewed === 'outside' ? 'root' : viewed;

  useEffect(() => service.onFileDrag((drag) => {
    setDragCount(drag.phase === 'enter' ? drag.count : 0);
    if (drag.phase === 'drop') setPending({ draft: drag.draft, folderId: defaultFolder });
  }), [service, defaultFolder]);

  const pick = useMutation({
    mutationFn: ({ kind }: { kind: 'files' | 'folders'; folderId?: string }) => service.pickUpload(kind === 'folders'),
    onSuccess: (draft, { folderId = defaultFolder }) => { if (draft) setPending({ draft, folderId }); },
    onError,
  });
  const start = useMutation({
    mutationFn: ({ draft, folderId }: PendingUpload) => service.startUpload(draft.id, folderId, policy),
    onSuccess: () => { setPending(null); },
  });
  return {
    pending, dragCount, start, policy, setPolicy,
    pick: pick.mutate,
    cancel: () => { start.reset(); setPending(null); },
  };
}
