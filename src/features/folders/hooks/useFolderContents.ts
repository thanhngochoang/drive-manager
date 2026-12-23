import { queryKeys } from '@/lib/queryKeys';
import { usePagedQuery } from '@/lib/usePagedQuery';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, FolderView, ItemSort } from '@/types/drive';

/** Có chữ tìm thì trả về các mục khớp tên ở mọi cấp bên trong folder. */
export function useFolderContents(folderId: string, sort: ItemSort, search: string) {
  const service = useDriveService();
  return usePagedQuery<DriveItem, FolderView>(
    queryKeys.folder(folderId, sort, search),
    (offset, limit) => (search === ''
      ? service.listFolder(folderId, sort, offset, limit)
      : service.searchFolder(folderId, search, sort, offset, limit)),
    (view) => view.children,
  );
}
