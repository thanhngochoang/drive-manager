import type { MergePreview, MergeTarget } from '@/types/drive';
import type { MockNode } from './seed';
import type { MockStore } from './mockStore';

interface MockMerge {
  preview: MergePreview;
  moves: { id: string; target: string }[];
  /** Từ trong ra ngoài */
  emptied: string[];
}

/** Bản rút gọn của phần gộp bên Rust: không xét file giống hệt nhau. */
export function mockMerge(store: MockStore, targets: MergeTarget[]): MockMerge {
  const groups: { keep: MockNode; others: MockNode[] }[] = [];
  const kept = new Set(targets.map((target) => target.keepId));
  const moves: MockMerge['moves'] = [];
  const gather = (target: string, others: MockNode[]) => {
    const folders = new Map<string, MockNode[]>();
    for (const node of [target, ...others.map((other) => other.id)].flatMap((id) => store.children(id))) {
      if (store.isFolder(node)) folders.set(node.name, [...(folders.get(node.name) ?? []), node]);
      else if (node.parent !== target) moves.push({ id: node.id, target });
    }
    for (const same of folders.values()) merge(same, target);
  };
  const merge = (same: MockNode[], target: string | null) => {
    const weight = (node: MockNode) => (kept.has(node.id) ? Infinity : store.children(node.id).length);
    const [keep, ...others] = same.toSorted((a, b) => (a.id === b.id ? 0 : weight(b) - weight(a)));
    if (!keep) return;
    if (target !== null && keep.parent !== target) moves.push({ id: keep.id, target });
    if (others.length > 0) groups.push({ keep, others });
    gather(keep.id, others);
  };
  for (const { folderIds } of targets) {
    const [folderId = ''] = folderIds;
    const folder = store.get(folderId);
    if (folderIds.length > 1) merge(folderIds.flatMap((id) => store.get(id) ?? []), null);
    else if (folder) merge(store.children(folder.parent).filter((node) => store.isFolder(node) && node.name === folder.name), folder.parent);
    else gather(folderId, []);
  }
  const folders = groups.flatMap(({ keep, others }) => [keep, ...others]);
  return {
    preview: {
      groups: groups.map(({ keep, others }) => ({ folder: store.item(keep), count: others.length + 1 })),
      groupCount: groups.length, removedCount: folders.length - groups.length,
      moveCount: moves.length, copyCount: 0, sharedCount: folders.filter((node) => node.shared).length,
    },
    moves,
    emptied: groups.flatMap(({ others }) => others.map((node) => node.id)).reverse(),
  };
}
