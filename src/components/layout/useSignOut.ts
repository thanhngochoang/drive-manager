import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clearSession } from '@/lib/authExpiry';
import { errorText } from '@/lib/errors';
import { useDriveService } from '@/services/DriveServiceContext';
import { useToast } from '@/ui/Toast';

export function useSignOut() {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: () => service.signOut(),
    onSuccess: ({ revoked }) => {
      clearSession(client, null);
      if (revoked) return;
      toast({
        tone: 'info', title: 'Đã đăng xuất trên máy này',
        description: 'Chưa thu hồi được quyền với Google. Bạn có thể gỡ quyền của Drive Manager trong tài khoản Google.',
      });
    },
    onError: (error) => {
      const { title, help } = errorText(error);
      toast({ tone: 'error', title, description: help });
    },
  });
}
