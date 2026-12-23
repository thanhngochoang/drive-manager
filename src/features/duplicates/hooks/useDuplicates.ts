import { queryKeys } from '@/lib/queryKeys';
import { usePagedQuery } from '@/lib/usePagedQuery';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DuplicateGroup, DuplicatePage } from '@/types/drive';

export function useDuplicates() {
  const service = useDriveService();
  return usePagedQuery<DuplicateGroup, DuplicatePage>(
    queryKeys.duplicates,
    (offset, limit) => service.listDuplicates(offset, limit),
    (page) => ({ items: page.groups, total: page.totalGroups }),
  );
}
