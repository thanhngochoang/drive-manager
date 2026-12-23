import { useState } from 'react';
import type { ItemSort } from '@/types/drive';
import type { PlacedNode } from '../treeModel';
import { useFolderTree } from './useFolderTree';

/** Cây bắt đầu từ folder đang xem, và ô đang chọn trong cây. */
export function useFolderDiagram(folderId: string, sort: ItemSort, enabled: boolean) {
  const tree = useFolderTree(folderId, sort, enabled);
  const [selectedKey, setSelectedKey] = useState(folderId);
  const nodes = tree.layout?.nodes;
  const node = (nodes?.find((placed) => placed.node.key === selectedKey) ?? nodes?.[0])?.node;

  const activate = ({ node: next, depth }: PlacedNode) => {
    if (next.kind === 'more') { tree.showMore(next.parentId); return; }
    setSelectedKey(next.key);
    if (!next.item.isFolder) return;
    if (next.error !== null) tree.retryBranch(next.key);
    else if (depth > 0) tree.setExpanded(next.key, !next.expanded);
  };
  return { tree, activate, selected: enabled && node?.kind === 'item' ? node.item : null };
}

export type FolderDiagram = ReturnType<typeof useFolderDiagram>;
