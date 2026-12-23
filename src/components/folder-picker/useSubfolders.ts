import { queryKeys } from '@/lib/queryKeys';
import { usePagedQuery } from '@/lib/usePagedQuery';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, FolderView } from '@/types/drive';

export function useSubfolders(folderId: string) {
  const service = useDriveService();
  return usePagedQuery<DriveItem, FolderView>(
    queryKeys.subfolders(folderId),
    (offset, limit) => service.listSubfolders(folderId, offset, limit),
    (view) => view.children,
  );
}
