import type { DriveItem, DuplicateGroup, PathSegment } from '@/types/drive';
import { createSeed, FOLDER_MIME, type MockNode } from './seed';

const ROOTS: Record<string, string> = { root: 'Drive của tôi', outside: 'Ngoài folder của bạn' };

/** Bản rút gọn của phần phân tích bên Rust, đủ để phát triển và test giao diện. */
export class MockStore {
  private readonly nodes = new Map(createSeed().map((node) => [node.id, node]));

  live(): MockNode[] {
    return [...this.nodes.values()].filter((node) => !this.inTrash(node));
  }

  trashRoots(): MockNode[] {
    return [...this.nodes.values()].filter((node) => node.trashed);
  }

  get(id: string): MockNode | undefined {
    return this.nodes.get(id);
  }

  setTrashed(id: string, trashed: boolean): void {
    const node = this.nodes.get(id);
    if (node) node.trashed = trashed;
  }

  move(id: string, parent: string): void {
    const node = this.nodes.get(id);
    if (node) node.parent = parent;
  }

  add(name: string, parent: string, size: number): void {
    const id = `${parent}/${name}/${String(this.nodes.size)}`;
    this.nodes.set(id, {
      id, name, parent, size, mimeType: 'application/octet-stream', md5: id,
      modifiedTime: new Date().toISOString(), shared: false, trashed: false, canTrash: true,
    });
  }

  folder(name: string, parent: string): MockNode {
    const existing = this.children(parent).find((node) => this.isFolder(node) && node.name === name);
    if (existing) return existing;
    const id = `${parent}/${name}`;
    const folder: MockNode = {
      id, name, parent, size: 0, mimeType: FOLDER_MIME, md5: null,
      modifiedTime: new Date().toISOString(), shared: false, trashed: false, canTrash: true,
    };
    this.nodes.set(id, folder);
    return folder;
  }

  emptyTrash(): void {
    for (const node of [...this.nodes.values()]) if (this.inTrash(node)) this.nodes.delete(node.id);
  }

  isFolder(node: MockNode): boolean {
    return node.mimeType === FOLDER_MIME;
  }

  children(parent: string): MockNode[] {
    return this.live().filter((node) => node.parent === parent);
  }

  trashedChildren(parent: string): DriveItem[] {
    return [...this.nodes.values()].filter((node) => node.parent === parent && !node.trashed)
      .map((node) => ({ ...this.item(node), path: [] }));
  }

  item(node: MockNode): DriveItem {
    const files = this.isFolder(node) ? this.filesUnder(node.id) : [node];
    return {
      id: node.id, name: node.name, mimeType: node.mimeType, isFolder: this.isFolder(node),
      size: sum(files), modifiedTime: node.modifiedTime, path: this.path(node),
      shared: node.shared, canTrash: node.canTrash, canMove: node.canTrash, synced: false, fileCount: this.isFolder(node) ? files.length : 0,
    };
  }

  rootItem(id: string): DriveItem {
    const files = this.filesUnder(id);
    return {
      id, name: ROOTS[id] ?? id, mimeType: FOLDER_MIME, isFolder: true, size: sum(files),
      modifiedTime: null, path: [], shared: false, canTrash: false, canMove: false, synced: false, fileCount: files.length,
    };
  }

  hasAncestor(node: MockNode, ids: ReadonlySet<string>): boolean {
    for (let parent = this.nodes.get(node.parent); parent; parent = this.nodes.get(parent.parent)) {
      if (ids.has(parent.id)) return true;
    }
    return false;
  }

  sameNameFolders(): DuplicateGroup[] {
    const groups = new Map<string, MockNode[]>();
    for (const node of this.live().filter((folder) => this.isFolder(folder))) {
      const key = `${node.parent}/${node.name}`;
      groups.set(key, [...(groups.get(key) ?? []), node]);
    }
    return [...groups].filter(([, nodes]) => nodes.length > 1).map(([key, nodes]) => {
      const files = nodes.toSorted((a, b) => this.children(b.id).length - this.children(a.id).length).map((node) => this.item(node));
      return { key, size: Math.max(...files.map((file) => file.size)), files };
    });
  }

  duplicates(): DuplicateGroup[] {
    const groups = new Map<string, MockNode[]>();
    for (const node of this.live()) {
      if (node.md5 !== null) groups.set(node.md5, [...(groups.get(node.md5) ?? []), node]);
    }
    return [...groups]
      .filter(([, nodes]) => nodes.length > 1)
      .map(([key, nodes]) => ({
        key,
        size: Math.max(...nodes.map((node) => node.size)),
        files: nodes
          .toSorted((a, b) => a.name.length - b.name.length || b.modifiedTime.localeCompare(a.modifiedTime))
          .map((node) => this.item(node)),
      }))
      .toSorted((a, b) => b.size * b.files.length - a.size * a.files.length);
  }

  private path(node: MockNode): PathSegment[] {
    const segments: PathSegment[] = [];
    let id = node.parent;
    for (let parent = this.nodes.get(id); parent; parent = this.nodes.get(id)) {
      segments.unshift({ id: parent.id, name: parent.name });
      id = parent.parent;
    }
    return [{ id, name: ROOTS[id] ?? id }, ...segments];
  }

  private filesUnder(id: string): MockNode[] {
    const isRoot = id in ROOTS;
    return [...this.nodes.values()].filter((node) => {
      if (this.isFolder(node)) return false;
      if (!isRoot && !this.hasAncestor(node, new Set([id]))) return false;
      if (isRoot && this.path(node)[0]?.id !== id) return false;
      return !this.inTrash(node);
    });
  }

  private inTrash(node: MockNode): boolean {
    let current: MockNode | undefined = node;
    while (current) {
      if (current.trashed) return true;
      current = this.nodes.get(current.parent);
    }
    return false;
  }
}

function sum(nodes: MockNode[]): number {
  return nodes.reduce((total, node) => total + node.size, 0);
}
