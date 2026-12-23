import { CaretDownIcon, CaretUpIcon } from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { FailedItemsDialog } from '@/components/feedback';
import { formatCount, formatPercent } from '@/lib/format';
import { useDriveService } from '@/services/DriveServiceContext';
import type { Transfer } from '@/types/drive';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { TransferRow } from './TransferRow';
import { isActive, summaryText } from './transferText';
import { useTransfers } from './transfersContext';

/** Thanh dưới cùng của app: gọn một dòng, mở ra để xem từng mục. */
export function TransferPanel() {
  const service = useDriveService();
  const { list } = useTransfers();
  const clear = useMutation({ mutationFn: () => service.clearTransfers() });
  const [open, setOpen] = useState(true);
  const [failures, setFailures] = useState<Transfer | null>(null);
  const [outdated, setOutdated] = useState<Transfer | null>(null);
  if (list.length === 0) return null;

  const active = list.filter(isActive);
  const total = active.reduce((sum, item) => sum + item.totalBytes, 0);
  const done = active.reduce((sum, item) => sum + item.bytes, 0);
  return (
    <section aria-label="Tải xuống và tải lên" className="shrink-0 border-t border-border bg-card">
      <header className="flex h-12 items-center gap-2 px-6">
        <p className="min-w-0 flex-1 truncate tabular-nums">
          <span role="status" className="font-semibold">{summaryText(list)}</span>
          {total > 0 && <span className="text-muted-foreground">, {formatPercent(Math.min(1, done / total))}</span>}
        </p>
        {active.length < list.length && <Button variant="ghost" onClick={() => { clear.mutate(); }}>Xoá mục đã xong</Button>}
        <IconButton
          label={open ? 'Thu gọn' : 'Xem từng mục'} aria-expanded={open}
          icon={open ? <CaretDownIcon size={18} /> : <CaretUpIcon size={18} />}
          onClick={() => { setOpen(!open); }}
        />
      </header>
      {open && (
        <ul className="max-h-[min(11rem,22vh)] divide-y divide-border overflow-y-auto border-t border-border px-6">
          {[...list].reverse().map((transfer) => (
            <TransferRow key={transfer.id} transfer={transfer} onShowFailures={() => { setFailures(transfer); }} onShowOutdated={() => { setOutdated(transfer); }} />
          ))}
        </ul>
      )}
      <FailedItemsDialog
        items={failures?.failed ?? []} onClose={() => { setFailures(null); }}
        title={`${formatCount(failures?.failed.length ?? 0)} file chưa tải được`}
        description="Bấm Thử lại để chỉ tải lại các file này."
      />
      <FailedItemsDialog
        items={outdated?.outdated ?? []} onClose={() => { setOutdated(null); }}
        title={`${formatCount(outdated?.outdated.length ?? 0)} file không tải lên`}
        description="Các file này trùng tên nhưng khác nội dung với file trên Drive. Đừng xoá bản trên máy nếu còn cần."
      />
    </section>
  );
}
