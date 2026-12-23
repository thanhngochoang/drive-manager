import { ArrowsClockwiseIcon, XIcon } from '@phosphor-icons/react';
import { formatCount } from '@/lib/format';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { Spinner } from '@/ui/Spinner';
import { LastUpdated } from './LastUpdated';
import { useScan } from './scanContext';

export function RescanButton() {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <ScanAction />
      <LastUpdated />
    </div>
  );
}

function ScanAction() {
  const { running, progress, start, cancel } = useScan();
  if (!running) {
    return <Button icon={<ArrowsClockwiseIcon size={16} aria-hidden="true" />} onClick={start}>Cập nhật</Button>;
  }
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 text-muted-foreground tabular-nums">
      <Spinner />
      {progress ? `Đã đọc ${formatCount(progress.items)} mục` : 'Đang cập nhật'}
      <IconButton label="Dừng cập nhật" icon={<XIcon size={16} />} onClick={cancel} />
    </div>
  );
}
