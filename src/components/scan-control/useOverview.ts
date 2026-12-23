import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';

export function useOverview() {
  const service = useDriveService();
  return useQuery({ queryKey: queryKeys.overview, queryFn: () => service.getOverview() });
}
