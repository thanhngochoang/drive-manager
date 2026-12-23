import { useCallback } from 'react';
import { errorText } from '@/lib/errors';
import { useToast } from './toastContext';

/** Báo lỗi của một thao tác bằng thông báo nổi. */
export function useErrorToast() {
  const toast = useToast();
  return useCallback((error: unknown) => {
    const { title, help } = errorText(error);
    toast({ tone: 'error', title, description: help });
  }, [toast]);
}
