import { GB, MB } from '@/lib/format';
import type { AppError, BatchResult, DriveItem, FileCategory, FileDrag, ItemSort, LogAction, LogEntry, Overview, Page } from '@/types/drive';
import type { DriveService, OnProgress } from './driveService';
import { mockMerge } from './mock/mockMerge';
import { mockDetails, mockPreview } from './mock/mockPreview';
import { mockThumbnail } from './mock/mockThumbnail';
import { MockStore } from './mock/mockStore';
import { MockTransfers } from './mock/mockTransfers';

interface MockOptions {
  /** Độ trễ mỗi lời gọi, ms */
  latency?: number;
  signedIn?: boolean;
  configured?: boolean;
  /** Nhận hàm giả lập kéo thả file */
  onDragHandler?: (handler: (drag: FileDrag) => void) => void;
  /** Đã có kết quả quét lưu từ lần trước */
  scanned?: boolean;
  /** Các mục mà Google sẽ từ chối, để thử lỗi một phần */
  failIds?: string[];
}

const ACCOUNT = { name: 'Người dùng thử', email: 'thu@example.com' };
const ARCHIVES = ['application/zip', 'application/vnd.rar'];

const error = (code: AppError['code']): AppError => ({ code, detail: '' });

const byOrder = ({ key, descending }: ItemSort) => (a: DriveItem, b: DriveItem) => {
  const order = key === 'size' ? a.size - b.size : (a[key] ?? '').localeCompare(b[key] ?? '', 'vi', { numeric: true });
  return (key === 'size' ? 0 : Number(b.isFolder) - Number(a.isFolder)) || (descending ? -order : order);
};

function page<T extends { size: number }>(items: T[], offset: number, limit: number): Page<T> {
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    totalSize: items.reduce((sum, item) => sum + item.size, 0),
  };
}

function categoryOf(mime: string): FileCategory {
  for (const kind of ['video', 'image', 'audio'] as const) if (mime.startsWith(`${kind}/`)) return kind;
  if (ARCHIVES.includes(mime)) return 'archive';
  return /pdf|document|text|sheet|presentation/.test(mime) ? 'document' : 'other';
}

export function createMockDriveService(options: MockOptions = {}): DriveService {
  const { latency = 180, configured = true, failIds = [] } = options;
  const store = new MockStore();
  let signedIn = options.signedIn ?? true;
  let updatedAt = Date.now();
  let downloadFolder = '/Users/thu/Downloads';
  let scanned = options.scanned ?? false;
  const transfers = new MockTransfers(latency, failIds, (name, parent, size) => { store.add(name, parent, size); });
  const log: LogEntry[] = [];
  let cancelled = false;
  const wait = (ms = latency) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

  function overview(): Overview {
    const nodes = store.live();
    const files = nodes.filter((node) => !store.isFolder(node)).map((node) => store.item(node));
    const large = files.filter((file) => file.size >= 100 * MB);
    const groups = store.duplicates();
    const total = (items: DriveItem[]) => items.reduce((sum, item) => sum + item.size, 0);
    const trashUsage = total(store.trashRoots().map((node) => ({ ...store.item(node), size: node.size })));
    const driveUsage = total(files) + trashUsage;
    const otherUsage = 1.1 * GB;
    return {
      quota: { limit: 15 * GB, usage: driveUsage + otherUsage, driveUsage, trashUsage, otherUsage },
      fileCount: files.length, folderCount: nodes.length - files.length, filesSize: total(files),
      duplicateGroups: groups.length,
      duplicateReclaimable: groups.reduce((sum, group) => sum + total(group.files.slice(1)), 0),
      trashCount: store.trashRoots().length,
      updatedAt, largeFileCount: large.length, largeFileSize: total(large),
    };
  }

  async function change(action: LogAction, ids: string[], apply: (id: string) => void, onProgress?: OnProgress): Promise<BatchResult> {
    const result: BatchResult = { succeeded: [], failed: [], leftBehind: [] };
    for (const id of ids) {
      onProgress?.({ done: result.succeeded.length, failed: result.failed.length, total: ids.length });
      await wait();
      if (failIds.includes(id)) {
        const node = store.get(id);
        const name = node?.name ?? id;
        const location = node ? store.item(node).path.map((folder) => folder.name).join(' › ') : '';
        result.failed.push({ id, name, error: error('PermissionDenied') });
        log.unshift({ at: Date.now(), action, name, location, error: error('PermissionDenied') });
      } else {
        apply(id);
        result.succeeded.push(id);
      }
    }
    return result;
  }

  const setTrashed = (ids: string[], trashed: boolean, onProgress?: OnProgress) =>
    change(trashed ? 'trash' : 'restore', ids, (id) => { store.setTrashed(id, trashed); }, onProgress);

  async function ready(): Promise<void> {
    await wait();
    if (!scanned) throw error('NotScanned');
  }

  return {
    async getSession() { await wait(); return { configured, account: signedIn ? ACCOUNT : null }; },
    async signIn() { await wait(latency * 8); signedIn = true; return ACCOUNT; },
    async cancelSignIn() { await wait(); },
    async signOut() { await wait(); signedIn = false; scanned = false; return { revoked: true }; },

    async startScan(full, onProgress) {
      cancelled = false;
      if (scanned && !full) { await wait(latency * 4); updatedAt = Date.now(); return overview(); }
      for (let step = 1; step <= 8; step += 1) {
        await wait();
        if (cancelled) throw error('ScanCancelled');
        onProgress({ items: step * 1000, bytes: step * 1.4 * GB });
      }
      scanned = true;
      updatedAt = Date.now();
      return overview();
    },
    async cancelScan() { cancelled = true; await wait(0); },
    async getOverview() { await wait(); return scanned ? overview() : null; },

    async listFiles({ search, category, minSize, sortBy, descending, offset, limit }) {
      await ready();
      const needle = search.trim().toLocaleLowerCase('vi');
      const files = store.live()
        .filter((node) => !store.isFolder(node) && node.size >= minSize)
        .filter((node) => category === 'all' || categoryOf(node.mimeType) === category)
        .filter((node) => node.name.toLocaleLowerCase('vi').includes(needle))
        .toSorted((a, b) => (descending ? -1 : 1) * (sortBy === 'size'
          ? a.size - b.size
          : a[sortBy].localeCompare(b[sortBy], 'vi')));
      return page(files.map((node) => store.item(node)), offset, limit);
    },
    async listFolder(folderId, sort, offset, limit) {
      await ready();
      const node = store.get(folderId);
      if (!node && folderId !== 'root' && folderId !== 'outside') throw error('NotFound');
      const children = store.children(folderId).map((child) => store.item(child));
      if (folderId === 'root') children.push(store.rootItem('outside'));
      children.sort(byOrder(sort));
      return { folder: node ? store.item(node) : store.rootItem(folderId), children: page(children, offset, limit) };
    },
    async searchFolder(folderId, search, sort, offset, limit) {
      await ready();
      const node = store.get(folderId);
      const needle = search.trim().toLocaleLowerCase('vi');
      const found = store.live().map((child) => store.item(child))
        .filter((item) => folderId === 'root' || item.path.some((segment) => segment.id === folderId))
        .filter((item) => item.name.toLocaleLowerCase('vi').includes(needle))
        .sort(byOrder(sort));
      return { folder: node ? store.item(node) : store.rootItem(folderId), children: page(found, offset, limit) };
    },
    async listSubfolders(folderId, offset, limit) {
      await ready();
      const node = store.get(folderId);
      const folders = store.children(folderId).filter((child) => store.isFolder(child)).map((child) => store.item(child));
      folders.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      return { folder: node ? store.item(node) : store.rootItem(folderId), children: page(folders, offset, limit) };
    },
    async listDuplicates(offset, limit) {
      await ready();
      const groups = store.duplicates();
      return {
        groups: groups.slice(offset, offset + limit), totalGroups: groups.length,
        reclaimable: overview().duplicateReclaimable,
      };
    },
    async listTrash(offset, limit) {
      await ready();
      return page(store.trashRoots().map((node) => ({ ...store.item(node), size: node.size })), offset, limit);
    },

    async listTrashFolder(folderId, offset, limit) {
      await ready();
      const node = store.get(folderId);
      if (!node) throw error('NotFound');
      return { folder: { ...store.item(node), path: [] }, children: page(store.trashedChildren(folderId), offset, limit) };
    },

    async previewTrash(ids) {
      await ready();
      const chosen = new Set(ids);
      const items = ids.flatMap((id) => store.get(id) ?? [])
        .filter((node) => !store.hasAncestor(node, chosen))
        .map((node) => store.item(node));
      return {
        items, totalSize: items.reduce((sum, item) => sum + item.size, 0),
        sharedCount: items.filter((item) => item.shared).length,
        folderCount: items.filter((item) => item.isFolder).length,
      };
    },
    async trashItems(ids, onProgress) { await ready(); return setTrashed(ids, true, onProgress); },
    async trashDuplicates(selections, onProgress) {
      await ready();
      if (selections.some(({ keepId, trashIds }) => trashIds.includes(keepId))) throw error('InvalidSelection');
      return setTrashed(selections.flatMap((selection) => selection.trashIds), true, onProgress);
    },
    async restoreItems(ids, onProgress) { await ready(); return setTrashed(ids, false, onProgress); },
    async emptyTrash() { await ready(); store.emptyTrash(); },
    async openInDrive() { await wait(0); },

    async getItemDetails(id) {
      await wait(latency * 2);
      const node = store.get(id);
      if (!node) throw error('NotFound');
      return mockDetails(node);
    },
    async previewFile(id) {
      await wait(latency * 3);
      const node = store.get(id);
      if (!node) throw error('NotFound');
      return mockPreview(node);
    },
    // Dữ liệu giả không có video thật nên trình phát sẽ báo không phát được
    videoUrl: (id) => `/mock-video/${encodeURIComponent(id)}`,
    async getVideoPoster() { await wait(); return null; },
    async getLargeImage() { await wait(); return null; },
    async getThumbnail(id) { await wait(); return mockThumbnail(store.get(id)?.mimeType ?? '', id); },
    async cancelPreview() { await wait(0); },
    async createFolder(parentId, name) { await ready(); return store.item(store.folder(name.trim(), parentId)); },
    async moveItems(ids, folderId, onProgress) {
      await ready();
      return change('move', ids, (id) => { store.move(id, folderId); }, onProgress);
    },
    async renameItem(id, name) {
      await ready();
      const node = store.get(id);
      if (!node) throw error('NotFound');
      if (store.children(node.parent).some((other) => other !== node && other.name === name && store.isFolder(other) === store.isFolder(node))) {
        throw error('NameTaken');
      }
      node.name = name;
      return store.item(node);
    },
    async listSameNameFolders() { await ready(); return store.sameNameFolders(); },
    async previewMerge(targets) { await ready(); return mockMerge(store, targets).preview; },
    async mergeFolders(targets, onProgress) {
      await ready();
      const { moves, emptied } = mockMerge(store, targets);
      const moved = new Map(moves.map(({ id, target }) => [id, target]));
      const result = await change('merge', [...moved.keys(), ...emptied], (id) => {
        const target = moved.get(id);
        if (target === undefined) store.setTrashed(id, true);
        else store.move(id, target);
      }, onProgress);
      return { ...result, succeeded: result.succeeded.filter((id) => emptied.includes(id)) };
    },
    async getLog() { await wait(); return [...log]; },
    async clearLog() { await wait(); log.length = 0; },

    async downloadItems(ids) {
      await wait();
      const wanted = ids.filter((id) => !transfers.isDownloading(id));
      for (const node of wanted.flatMap((id) => store.get(id) ?? [])) {
        const { name, isFolder, size, fileCount } = store.item(node);
        transfers.start({ direction: 'download', name, isFolder, totalBytes: size, totalFiles: Math.max(fileCount, 1) }, node.id);
      }
      return ids.length - wanted.length;
    },
    async getDownloadFolder() { await wait(0); return downloadFolder; },
    async pickDownloadFolder() { await wait(); downloadFolder = '/Users/thu/Documents/Từ Drive'; return downloadFolder; },
    async pickUpload(folders) { await wait(); return transfers.draft(folders ? ['Ảnh mới'] : ['anh-bia.psd', 'ghi-chu.txt']); },
    async startUpload(draftId, folderId) { await wait(); transfers.upload(draftId, folderId); },
    async cancelTransfer(id) { await wait(0); transfers.cancel(id); },
    async retryTransfer(id) { await wait(0); transfers.retry(id); },
    async clearTransfers() { await wait(0); transfers.clear(); },
    async revealTransfer() { await wait(0); },
    watchTransfers: (onChange) => transfers.watch(onChange),
    onFileDrag: (handler) => { options.onDragHandler?.(handler); return () => undefined; },
    onMouseNavigate: () => () => undefined,
    onSwipe: () => () => undefined,
  };
}
