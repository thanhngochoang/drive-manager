import { queryKeys } from '@/lib/queryKeys';
import { usePagedQuery } from '@/lib/usePagedQuery';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, FolderView } from '@/types/drive';

export function useTrashFolder(folderId: string) {
  const service = useDriveService();
  return usePagedQuery<DriveItem, FolderView>(
    queryKeys.trashFolder(folderId),
    (offset, limit) => service.listTrashFolder(folderId, offset, limit),
    (view) => view.children,
  );
}
