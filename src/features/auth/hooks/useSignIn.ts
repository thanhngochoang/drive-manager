import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { Session } from '@/types/drive';

export function useSignIn() {
  const service = useDriveService();
  const client = useQueryClient();
  // Chỉ đọc cache: lý do quay lại màn hình đăng nhập
  const { data: notice } = useQuery<'expired' | null>({
    queryKey: queryKeys.authNotice, queryFn: () => null, initialData: null,
  });
  const signIn = useMutation({
    mutationFn: () => service.signIn(),
    onSuccess: (account) => {
      client.setQueryData(queryKeys.authNotice, null);
      client.setQueryData<Session>(queryKeys.session, { configured: true, account });
    },
  });
  return {
    expired: notice === 'expired',
    waiting: signIn.isPending,
    error: signIn.error,
    signIn: () => { signIn.mutate(); },
    cancel: () => { void service.cancelSignIn(); },
  };
}
