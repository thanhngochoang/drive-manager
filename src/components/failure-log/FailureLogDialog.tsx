import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorText } from '@/lib/errors';
import { formatCount, formatDateTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { LogAction, LogEntry } from '@/types/drive';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Skeleton } from '@/ui/Skeleton';

const ACTIONS: Record<LogAction, string> = {
  trash: 'Không xoá được', restore: 'Không khôi phục được', move: 'Không chuyển được', merge: 'Không gộp được',
};

export function FailureLogDialog({ onClose }: { onClose: () => void }) {
  const service = useDriveService();
  const client = useQueryClient();
  const { data: entries, error: loadError } = useQuery({ queryKey: queryKeys.log, queryFn: () => service.getLog() });
  const clear = useMutation({
    mutationFn: () => service.clearLog(),
    onSuccess: () => { client.setQueryData(queryKeys.log, []); },
  });
  const error = clear.error ?? loadError;
  return (
    <Dialog
      open onOpenChange={(open) => { if (!open) onClose(); }} title="Nhật ký lỗi"
      description="Các mục không xoá, khôi phục hoặc chuyển được. Giữ 500 dòng gần nhất, xoá khi đăng xuất."
      footer={entries === undefined || entries.length === 0 ? undefined : (
        <>
          <span className="mr-auto self-center text-muted-foreground tabular-nums">{formatCount(entries.length)} dòng</span>
          <Button loading={clear.isPending} onClick={() => { clear.mutate(); }}>Xoá nhật ký</Button>
          <Button variant="primary" onClick={onClose}>Đóng</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {error && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
        {entries === undefined && !error && <Skeleton className="h-24" />}
        {entries?.length === 0 && <p className="text-muted-foreground">Chưa có lỗi nào.</p>}
        {entries !== undefined && entries.length > 0 && (
          <ul aria-label="Các mục bị lỗi" className="divide-y divide-border rounded-control border border-border">
            {entries.map((entry, index) => <LogRow key={index} entry={entry} />)}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

function LogRow({ entry: { at, action, name, location, error } }: { entry: LogEntry }) {
  const { title, help } = errorText(error);
  return (
    <li className="px-3 py-2 select-text">
      <p className="font-medium wrap-anywhere">{name}</p>
      <p className="text-xs wrap-anywhere text-muted-foreground tabular-nums">
        {ACTIONS[action]} lúc {formatDateTime(new Date(at).toISOString())}{location !== '' && `, ở ${location}`}
      </p>
      <p className="mt-1 text-muted-foreground">{title}. {help}</p>
      {error.detail !== '' && <p className="text-xs wrap-anywhere text-muted-foreground">Chi tiết: {error.detail}</p>}
    </li>
  );
}
