import {
  ArrowClockwiseIcon, CheckCircleIcon, DownloadSimpleIcon, FolderOpenIcon, UploadSimpleIcon, WarningCircleIcon, XIcon,
} from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import { errorText } from '@/lib/errors';
import { useDriveService } from '@/services/DriveServiceContext';
import type { Transfer } from '@/types/drive';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { useErrorToast } from '@/ui/Toast';
import { isActive, progressText } from './transferText';

interface TransferRowProps {
  transfer: Transfer;
  onShowFailures: () => void;
  onShowOutdated: () => void;
}

export function TransferRow({ transfer, onShowFailures, onShowOutdated }: TransferRowProps) {
  const service = useDriveService();
  const onError = useErrorToast();
  const act = useMutation({ mutationFn: (action: () => Promise<void>) => action(), onError });
  const { id, name, state, bytes, totalBytes, error, failed, canReveal, isFolder, outdated } = transfer;
  const canRetry = state === 'failed' || state === 'cancelled';
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <StateIcon transfer={transfer} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate font-medium" title={name}>{name}</p>
        {isActive(transfer) && (
          <ProgressBar label={`Tiến độ ${name}`} max={totalBytes} segments={[{ value: bytes, className: 'bg-primary' }]} />
        )}
        <p className="text-xs text-muted-foreground tabular-nums">
          {progressText(transfer)}
          {state === 'failed' && error !== null && !(isFolder && failed.length > 0) && `. ${errorText(error).help}`}
        </p>
      </div>
      {isFolder && failed.length > 0 && !isActive(transfer) && <Button variant="ghost" onClick={onShowFailures}>Xem lỗi</Button>}
      {outdated.length > 0 && !isActive(transfer) && <Button variant="ghost" onClick={onShowOutdated}>Xem file cũ hơn</Button>}
      {canReveal && (
        <IconButton label={`Mở nơi lưu ${name}`} icon={<FolderOpenIcon size={18} />} onClick={() => { act.mutate(() => service.revealTransfer(id)); }} />
      )}
      {canRetry && (
        <IconButton label={`Thử lại ${name}`} icon={<ArrowClockwiseIcon size={18} />} onClick={() => { act.mutate(() => service.retryTransfer(id)); }} />
      )}
      {isActive(transfer) && (
        <IconButton label={`Huỷ tải ${name}`} icon={<XIcon size={18} />} onClick={() => { act.mutate(() => service.cancelTransfer(id)); }} />
      )}
    </li>
  );
}

function StateIcon({ transfer: { state, direction } }: { transfer: Transfer }) {
  if (state === 'done') return <CheckCircleIcon size={20} weight="fill" className="shrink-0 text-success" aria-hidden="true" />;
  if (state === 'failed') return <WarningCircleIcon size={20} weight="fill" className="shrink-0 text-destructive-text" aria-hidden="true" />;
  const Glyph = direction === 'download' ? DownloadSimpleIcon : UploadSimpleIcon;
  return <Glyph size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />;
}
