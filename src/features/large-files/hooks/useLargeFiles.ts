import { queryKeys } from '@/lib/queryKeys';
import { usePagedQuery } from '@/lib/usePagedQuery';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem } from '@/types/drive';
import type { FileFilterState } from './useFileFilter';

export function useLargeFiles(filter: FileFilterState['filter']) {
  const service = useDriveService();
  return usePagedQuery<DriveItem>(
    queryKeys.files(filter),
    (offset, limit) => service.listFiles({ ...filter, offset, limit }),
    (page) => page,
    true,
  );
}
