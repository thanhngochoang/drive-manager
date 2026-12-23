import { hierarchy } from 'd3-hierarchy';
import type { DriveItem, FolderView } from '@/types/drive';

export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 52;
const COLUMN = NODE_WIDTH + 56;
const ROW = NODE_HEIGHT + 12;
const PADDING = 16;

export interface BranchState {
  view: FolderView | undefined;
  error: unknown;
}

interface BaseNode {
  key: string;
  children: TreeNodeData[];
}
export interface ItemNode extends BaseNode {
  kind: 'item';
  item: DriveItem;
  /** Phần dung lượng trong folder cha, 0 đến 1 */
  share: number;
  expanded: boolean;
  loading: boolean;
  error: unknown;
}
/** Ô "Còn N mục" */
export interface MoreNode extends BaseNode {
  kind: 'more';
  parentId: string;
  count: number;
  size: number;
}
export type TreeNodeData = ItemNode | MoreNode;

export interface PlacedNode {
  node: TreeNodeData;
  parentKey: string | null;
  depth: number;
  position: number;
  siblings: number;
  x: number;
  y: number;
}
export interface TreeLayout {
  nodes: PlacedNode[];
  edges: { key: string; from: PlacedNode; to: PlacedNode }[];
  width: number;
  height: number;
}

export function buildTree(
  item: DriveItem, share: number, depth: number,
  isExpanded: (id: string, depth: number) => boolean, branches: ReadonlyMap<string, BranchState>,
): ItemNode {
  const expanded = item.isFolder && isExpanded(item.id, depth);
  const branch = expanded ? branches.get(item.id) : undefined;
  const view = branch?.view;
  const error = branch?.error ?? null;
  const children: TreeNodeData[] = (view?.children.items ?? []).map((child) => buildTree(
    child, view && view.folder.size > 0 ? child.size / view.folder.size : 0, depth + 1, isExpanded, branches,
  ));
  if (view && view.children.total > view.children.items.length) {
    const shown = view.children.items.reduce((sum, child) => sum + child.size, 0);
    children.push({
      kind: 'more', key: `${item.id}:more`, parentId: item.id, children: [],
      count: view.children.total - view.children.items.length,
      size: Math.max(0, view.children.totalSize - shown),
    });
  }
  return {
    kind: 'item', key: item.id, item, share, expanded, children, error,
    loading: expanded && view === undefined && error === null,
  };
}

/** Folder cha nằm ngang hàng với con nặng nhất, nên nhánh nặng nhất luôn chạy dọc mép trên. */
export function layoutTree(root: ItemNode): TreeLayout {
  const tree = hierarchy<TreeNodeData>(root, (node) => node.children);
  let row = 0;
  const placed = new Map<string, PlacedNode>();
  const nodes: PlacedNode[] = [];
  const edges: TreeLayout['edges'] = [];
  tree.eachBefore((point) => {
    const siblings = point.parent?.children ?? [point];
    const position = siblings.indexOf(point);
    // Con đầu dùng chung hàng với cha; các con sau mở hàng mới
    if (position > 0) row += 1;
    const current: PlacedNode = {
      node: point.data, parentKey: point.parent?.data.key ?? null, depth: point.depth,
      position: position + 1, siblings: siblings.length,
      x: PADDING + point.depth * COLUMN, y: PADDING + row * ROW,
    };
    placed.set(point.data.key, current);
    nodes.push(current);
    const from = current.parentKey === null ? undefined : placed.get(current.parentKey);
    if (from) edges.push({ key: current.node.key, from, to: current });
  });
  return {
    nodes, edges,
    width: PADDING * 2 + tree.height * COLUMN + NODE_WIDTH,
    height: PADDING * 2 + row * ROW + NODE_HEIGHT,
  };
}
