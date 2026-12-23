import { expect, it } from 'vitest';
import type { DriveItem, FolderView } from '@/types/drive';
import { buildTree, layoutTree, type BranchState } from './treeModel';

const item = (id: string, size: number, isFolder = true): DriveItem => ({
  id, name: id, mimeType: '', isFolder, size, modifiedTime: null, path: [], shared: false, canTrash: true, canMove: true, synced: false, fileCount: 0,
});
const root = item('root', 100);
const view: FolderView = {
  folder: root, children: { items: [item('a', 60), item('b.zip', 30, false)], total: 5, totalSize: 100 },
};
const branches = new Map<string, BranchState>([['root', { view, error: null }]]);

it('tính tỉ lệ và gộp phần còn lại', () => {
  const tree = buildTree(root, 1, 0, (id) => id === 'root', branches);
  expect(tree.children.map((child) => (child.kind === 'item' ? child.share : child.kind))).toEqual([0.6, 0.3, 'more']);
  expect(tree.children.at(-1)).toMatchObject({ kind: 'more', count: 3, size: 10 });
});

it('nhánh đang mở mà chưa có dữ liệu thì báo đang tải', () => {
  const tree = buildTree(root, 1, 0, () => true, branches);
  expect(tree.children[0]).toMatchObject({ key: 'a', loading: true });
  expect(tree.children[1]).toMatchObject({ key: 'b.zip', expanded: false, loading: false });
});

it('con nặng nhất nằm ngang hàng cha, không ô nào đè lên nhau', () => {
  const { nodes, edges } = layoutTree(buildTree(root, 1, 0, (id) => id === 'root', branches));
  expect(nodes[1]?.y).toBe(nodes[0]?.y);
  expect(new Set(nodes.map(({ x, y }) => `${String(x)},${String(y)}`)).size).toBe(nodes.length);
  expect(edges).toHaveLength(3);
});
