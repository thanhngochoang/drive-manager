import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { ItemSort } from '@/types/drive';
import { buildTree, layoutTree, type BranchState } from '../treeModel';

const INITIAL_LIMIT = 8;
const MORE_STEP = 20;

/** Mặc định mở folder đang xem và các folder cấp 1; dữ liệu nhánh chỉ tải khi mở. */
export function useFolderTree(rootId: string, sort: ItemSort, enabled: boolean) {
  const service = useDriveService();
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [limits, setLimits] = useState<ReadonlyMap<string, number>>(new Map());
  const [defaultDepth, setDefaultDepth] = useState(1);

  const options = (id: string) => {
    const limit = limits.get(id) ?? INITIAL_LIMIT;
    return { queryKey: queryKeys.tree(id, sort, limit), queryFn: () => service.listFolder(id, sort, 0, limit) };
  };
  const root = useQuery({ ...options(rootId), enabled, placeholderData: keepPreviousData });
  const firstLevel = !enabled ? [] : root.data?.children.items.filter((item) => item.isFolder).map((item) => item.id) ?? [];
  const expandedIds = [...new Set([
    ...(defaultDepth >= 1 ? firstLevel.filter((id) => overrides.get(id) !== false) : []),
    ...[...overrides].filter(([id, open]) => open && id !== rootId).map(([id]) => id),
  ])];
  const branchQueries = useQueries({
    queries: expandedIds.map((id) => ({ ...options(id), placeholderData: keepPreviousData })),
  });

  const branches = new Map<string, BranchState>([[rootId, { view: root.data, error: null }]]);
  expandedIds.forEach((id, index) => {
    const query = branchQueries[index];
    // Dữ liệu giữ tạm có thể thuộc folder khác khi danh sách truy vấn đổi thứ tự
    const view = query?.data?.folder.id === id ? query.data : undefined;
    branches.set(id, { view, error: view ? null : query?.error ?? null });
  });
  const isExpanded = (id: string, depth: number) => overrides.get(id) ?? depth <= defaultDepth;
  const layout = root.data
    ? layoutTree(buildTree(root.data.folder, 1, 0, isExpanded, branches))
    : null;

  return {
    layout,
    error: root.error,
    retry: () => { void root.refetch(); },
    retryBranch: (id: string) => { void branchQueries[expandedIds.indexOf(id)]?.refetch(); },
    setExpanded: (id: string, open: boolean) => { setOverrides((current) => new Map(current).set(id, open)); },
    showMore: (id: string) => {
      setLimits((current) => new Map(current).set(id, (current.get(id) ?? INITIAL_LIMIT) + MORE_STEP));
    },
    collapseAll: () => { setDefaultDepth(0); setOverrides(new Map()); },
  };
}

export type FolderTree = ReturnType<typeof useFolderTree>;
