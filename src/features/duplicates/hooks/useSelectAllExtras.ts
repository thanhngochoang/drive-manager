import { useMutation } from '@tanstack/react-query';
import { errorText } from '@/lib/errors';
import { useToast } from '@/ui/Toast';
import type { DuplicateChoices } from './useDuplicateChoices';
import type { useDuplicates } from './useDuplicates';

/** "Tất cả" gồm cả các nhóm chưa cuộn tới, nên tải hết trước khi chọn. */
export function useSelectAllExtras({ query }: ReturnType<typeof useDuplicates>, choices: DuplicateChoices) {
  const toast = useToast();
  return useMutation({
    mutationFn: async () => {
      let result: Pick<typeof query, 'data' | 'hasNextPage' | 'error'> = query;
      while (result.hasNextPage) {
        result = await query.fetchNextPage();
        if (result.error) throw result.error;
      }
      choices.selectAllExtras(result.data?.pages.flatMap((page) => page.groups) ?? []);
    },
    onError: (error) => {
      const { title, help } = errorText(error);
      toast({ tone: 'error', title, description: help });
    },
  });
}
