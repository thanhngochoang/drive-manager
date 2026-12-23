import { useMutation } from '@tanstack/react-query';
import { useDriveService } from '@/services/DriveServiceContext';
import { useErrorToast } from '@/ui/Toast';

export function useOpenInDrive() {
  const service = useDriveService();
  return useMutation({ mutationFn: (id: string) => service.openInDrive(id), onError: useErrorToast() }).mutate;
}
