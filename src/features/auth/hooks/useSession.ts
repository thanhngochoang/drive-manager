import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';

export function useSession() {
  const service = useDriveService();
  return useQuery({ queryKey: queryKeys.session, queryFn: () => service.getSession() });
}
