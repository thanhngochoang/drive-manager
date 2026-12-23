import { ArrowCounterClockwiseIcon, FolderSimpleIcon, FoldersIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import { formatCount } from '@/lib/format';
import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import type { Job, JobKind } from './jobQueue';
import { useJobList, useJobs } from './jobsContext';

const KINDS = {
  move: { Icon: FolderSimpleIcon, name: 'Di chuyển', done: 'Đã chuyển' },
  merge: { Icon: FoldersIcon, name: 'Gộp folder', done: 'Gộp folder: đã xong' },
  trash: { Icon: TrashIcon, name: 'Xoá', done: 'Đã xoá' },
  restore: { Icon: ArrowCounterClockwiseIcon, name: 'Khôi phục', done: 'Đã khôi phục' },
} satisfies Record<JobKind, object>;

function jobText({ kind, running, progress, itemIds }: Job): string {
  const { name, done } = KINDS[kind];
  if (!running && kind === 'merge') return 'Đang chờ: gộp folder';
  if (!running) return `Đang chờ: ${name.toLocaleLowerCase('vi')} ${formatCount(itemIds.length)} mục`;
  if (progress === null) return `${name}: đang chuẩn bị…`;
  const failed = progress.failed > 0 ? `, ${formatCount(progress.failed)} mục lỗi` : '';
  return `${done} ${formatCount(progress.done)}/${formatCount(progress.total)} mục${failed}`;
}

/** Thanh dưới cùng của app: việc đang chạy và các việc đang chờ. */
export function JobPanel() {
  const { queue } = useJobs();
  const jobs = useJobList();
  if (jobs.length === 0) return null;
  return (
    <section aria-label="Việc đang chạy" className="shrink-0 border-t border-border bg-card">
      <ul className="max-h-36 divide-y divide-border overflow-y-auto px-6">
        {jobs.map((job) => <JobRow key={job.id} job={job} onCancel={() => { queue.cancel(job.id); }} />)}
      </ul>
    </section>
  );
}

function JobRow({ job, onCancel }: { job: Job; onCancel: () => void }) {
  const { Icon, name } = KINDS[job.kind];
  const { progress, running } = job;
  return (
    <li className="flex h-12 items-center gap-3">
      <Icon size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className={running ? 'font-semibold whitespace-nowrap tabular-nums' : 'min-w-0 flex-1 truncate text-muted-foreground'}>
        {jobText(job)}
      </p>
      {running && (
        <div className="min-w-0 flex-1">
          <ProgressBar
            label={`Tiến độ ${name.toLocaleLowerCase('vi')}`} max={progress?.total ?? 1}
            segments={[
              { value: progress?.done ?? 0, className: 'bg-primary' }, { value: progress?.failed ?? 0, className: 'bg-destructive' },
            ]}
          />
        </div>
      )}
      {!running && <IconButton label={`Bỏ việc ${name.toLocaleLowerCase('vi')} đang chờ`} icon={<XIcon size={18} />} onClick={onCancel} />}
    </li>
  );
}
