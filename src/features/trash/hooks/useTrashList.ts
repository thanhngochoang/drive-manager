import { queryKeys } from '@/lib/queryKeys';
import { usePagedQuery } from '@/lib/usePagedQuery';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem } from '@/types/drive';

export function useTrashList() {
  const service = useDriveService();
  return usePagedQuery<DriveItem>(
    queryKeys.trash, (offset, limit) => service.listTrash(offset, limit), (page) => page,
  );
}
