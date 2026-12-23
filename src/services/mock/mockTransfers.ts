import { MB } from '@/lib/format';
import type { Transfer, UploadDraft } from '@/types/drive';

type NewTransfer = Pick<Transfer, 'direction' | 'name' | 'isFolder' | 'totalBytes' | 'totalFiles'>;

const STEPS = 20;
const UPLOAD_SIZE = 24 * MB;

/** Hàng đợi tải giả: tiến độ chạy theo đồng hồ, mục trong failIds sẽ lỗi. */
export class MockTransfers {
  private list: Transfer[] = [];
  private drafts = new Map<number, string[]>();
  private listeners = new Set<(transfers: Transfer[]) => void>();
  private nextId = 1;
  private readonly keys = new Map<number, string>();

  constructor(
    private readonly latency: number,
    private readonly failIds: string[],
    private readonly onUploaded: (name: string, parent: string, size: number) => void,
  ) {}

  watch(listener: (transfers: Transfer[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.list);
    return () => { this.listeners.delete(listener); };
  }

  draft(names: string[]): UploadDraft {
    const id = this.nextId++;
    this.drafts.set(id, names);
    return { id, names };
  }

  upload(draftId: number, folderId: string): void {
    for (const name of this.drafts.get(draftId) ?? []) {
      const size = { totalBytes: UPLOAD_SIZE, totalFiles: 1 };
      this.start({ direction: 'upload', name, isFolder: false, ...size }, folderId);
    }
    this.drafts.delete(draftId);
  }

  isDownloading(key: string): boolean {
    return this.list.some(({ id, state, direction }) => direction === 'download' && state === 'running' && this.keys.get(id) === key);
  }

  start(transfer: NewTransfer, key: string): void {
    const id = this.nextId++;
    this.keys.set(id, key);
    this.list = [...this.list, { ...transfer, id, state: 'running', bytes: 0, doneFiles: 0, error: null, failed: [], unchanged: 0, replaced: 0, outdated: [], canReveal: false }];
    this.emit();
    this.tick(id);
  }

  retry(id: number): void {
    this.failIds.length = 0;
    this.update(id, { state: 'running', error: null, bytes: 0 });
    this.tick(id);
  }

  cancel(id: number): void { this.update(id, { state: 'cancelled' }); }

  clear(): void {
    this.list = this.list.filter(({ state }) => state === 'running');
    this.emit();
  }

  private tick(id: number): void {
    setTimeout(() => {
      const item = this.list.find((transfer) => transfer.id === id);
      if (item?.state !== 'running') return;
      const key = this.keys.get(id) ?? '';
      const bytes = Math.min(item.totalBytes, item.bytes + item.totalBytes / STEPS);
      if (this.failIds.includes(key)) {
        this.update(id, { state: 'failed', error: { code: 'Offline', detail: '' } });
      } else if (bytes < item.totalBytes) {
        this.update(id, { bytes });
        this.tick(id);
      } else {
        if (item.direction === 'upload') this.onUploaded(item.name, key, item.totalBytes);
        this.update(id, { bytes, state: 'done', doneFiles: item.totalFiles, canReveal: item.direction === 'download' });
      }
    }, this.latency);
  }

  private update(id: number, change: Partial<Transfer>): void {
    this.list = this.list.map((transfer) => (transfer.id === id ? { ...transfer, ...change } : transfer));
    this.emit();
  }

  private emit(): void { for (const listener of this.listeners) listener(this.list); }
}
