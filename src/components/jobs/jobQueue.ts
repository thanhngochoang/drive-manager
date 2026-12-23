import type { OnProgress } from '@/services/driveService';
import type { BatchProgress } from '@/types/drive';

export type JobKind = 'move' | 'merge' | 'trash' | 'restore';

export interface Job {
  id: number;
  kind: JobKind;
  /** Các mục đang bị tác động, để danh sách không cho chọn lại */
  itemIds: string[];
  running: boolean;
  /** null khi chưa có con số nào từ Rust */
  progress: BatchProgress | null;
}

export interface JobRequest<Result> {
  kind: JobKind;
  itemIds: string[];
  run: (onProgress: OnProgress) => Promise<Result>;
}

/** Người dùng bỏ việc còn đang chờ; không phải lỗi. */
export class JobCancelled extends Error {}

interface Task {
  start: () => Promise<void>;
  cancel: () => void;
}

/** Chạy lần lượt từng việc theo thứ tự bấm. */
export class JobQueue {
  private jobs: readonly Job[] = [];
  private readonly tasks = new Map<number, Task>();
  private readonly listeners = new Set<() => void>();
  private lastId = 0;

  readonly snapshot = () => this.jobs;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /** Hứa trả kết quả khi việc chạy xong. */
  readonly add = <Result>({ kind, itemIds, run }: JobRequest<Result>): Promise<Result> => new Promise((resolve, reject) => {
    this.lastId += 1;
    const id = this.lastId;
    this.tasks.set(id, {
      start: () => run((progress) => { this.update(id, { progress }); }).then(resolve, reject),
      cancel: () => { reject(new JobCancelled()); },
    });
    this.set([...this.jobs, { id, kind, itemIds, running: false, progress: null }]);
    void this.advance();
  });

  /** Chỉ bỏ được việc chưa chạy. */
  readonly cancel = (id: number) => {
    if (this.jobs.some((job) => job.id === id && !job.running)) {
      this.tasks.get(id)?.cancel();
      this.remove(id);
    }
  };

  readonly cancelWaiting = () => { for (const { id } of this.jobs) this.cancel(id); };

  private async advance(): Promise<void> {
    const [next] = this.jobs;
    if (!next || next.running) return;
    this.update(next.id, { running: true });
    await this.tasks.get(next.id)?.start();
    this.remove(next.id);
    void this.advance();
  }

  private remove(id: number) {
    this.tasks.delete(id);
    this.set(this.jobs.filter((job) => job.id !== id));
  }

  private update(id: number, change: Partial<Job>) {
    this.set(this.jobs.map((job) => (job.id === id ? { ...job, ...change } : job)));
  }

  private set(jobs: readonly Job[]) {
    this.jobs = jobs;
    for (const listener of this.listeners) listener();
  }
}
