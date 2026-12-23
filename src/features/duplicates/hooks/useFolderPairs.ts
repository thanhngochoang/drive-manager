import { useEffect, useMemo } from 'react';
import { toFolderPairs } from '../folderPairs';
import type { useDuplicates } from './useDuplicates';

/** Cặp folder chỉ đúng khi đã có đủ mọi nhóm, nên tải hết trước khi hiện. */
export function useFolderPairs({ query, items, loadMore }: ReturnType<typeof useDuplicates>, enabled: boolean) {
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  useEffect(() => {
    if (enabled && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) loadMore();
  }, [enabled, hasNextPage, isFetchingNextPage, isFetchNextPageError, loadMore]);
  const ready = enabled && !hasNextPage;
  return useMemo(() => (ready ? toFolderPairs(items) : null), [ready, items]);
}
