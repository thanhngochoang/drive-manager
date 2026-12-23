import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import { useToast } from '@/ui/Toast';

export function useEmptyTrash(onDone: () => void) {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: () => service.emptyTrash(),
    onSuccess: async () => {
      onDone();
      toast({
        tone: 'success', title: 'Đã dọn sạch thùng rác',
        description: 'Google có thể cần ít phút để cập nhật dung lượng.',
      });
      await client.invalidateQueries({ queryKey: queryKeys.drive });
    },
  });
}
