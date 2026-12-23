import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import type { Page } from '@/types/drive';

const PAGE_SIZE = 100;

/** Tải dần danh sách theo trang từ Rust và gộp lại thành một mảng. */
export function usePagedQuery<Item, Result = Page<Item>>(
  queryKey: QueryKey,
  fetchPage: (offset: number, limit: number) => Promise<Result>,
  toPage: (result: Result) => Pick<Page<Item>, 'items' | 'total'>,
  /** Giữ danh sách cũ trong lúc tải bộ lọc mới, để bảng không nhấp nháy */
  keepPrevious = false,
) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + toPage(page).items.length, 0);
      return loaded < toPage(last).total && toPage(last).items.length > 0 ? loaded : undefined;
    },
    placeholderData: keepPrevious ? (previous) => previous : undefined,
  });
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  // toPage là hàm thuần, chỉ phụ thuộc vào data
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => data?.pages.flatMap((page) => toPage(page).items) ?? [], [data]);
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { query, first: data?.pages[0], items, loadMore };
}
