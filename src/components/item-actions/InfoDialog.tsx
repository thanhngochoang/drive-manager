import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import { useOpenFolder } from '@/components/navigation';
import { errorText } from '@/lib/errors';
import { fileTypeName } from '@/lib/fileType';
import { formatBitrate, formatBytes, formatCount, formatDateTime, formatDuration } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, ItemDetails } from '@/types/drive';
import { Alert } from '@/ui/Alert';
import { Dialog } from '@/ui/Dialog';
import { Spinner } from '@/ui/Spinner';

interface InfoDialogProps {
  item: DriveItem;
  onClose: () => void;
  /** Đi tới folder khác thì đóng luôn các hộp thoại đang mở */
  onLeave: () => void;
}

export function InfoDialog({ item, onClose, onLeave }: InfoDialogProps) {
  const service = useDriveService();
  const openFolder = useOpenFolder();
  const { data, error, isPending } = useQuery({
    queryKey: queryKeys.details(item.id), queryFn: () => service.getItemDetails(item.id),
  });
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }} title="Thông tin">
      <dl className="grid grid-cols-[136px_minmax(0,1fr)] gap-x-4 gap-y-2.5">
        <Row label="Tên">{item.name}</Row>
        <Row label="Loại">{fileTypeName(item)}</Row>
        <Row label="Dung lượng">{formatBytes(item.size)}{item.size >= 1024 && ` (${formatCount(item.size)} byte)`}</Row>
        {item.isFolder && <Row label="Bên trong">{formatCount(item.fileCount)} file</Row>}
        {item.path.length > 0 && (
          <Row label="Vị trí">
            <PathBreadcrumb segments={item.path} onSelect={(folderId) => { onLeave(); openFolder(folderId); }} />
          </Row>
        )}
        <Row label="Sửa lần cuối">{formatDateTime(item.modifiedTime)}{data?.lastEditor != null && `, bởi ${data.lastEditor}`}</Row>
        <Row label="Chia sẻ">{item.shared ? 'Đang chia sẻ' : 'Chỉ mình bạn'}</Row>
        {data && <Details details={data} size={item.size} />}
      </dl>
      {isPending && <p role="status" className="flex items-center gap-2 pt-4 text-muted-foreground"><Spinner />Đang lấy thêm từ Drive…</p>}
      {error && <div className="pt-4"><Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert></div>}
    </Dialog>
  );
}

function Details({ details, size }: { details: ItemDetails; size: number }) {
  const { createdTime, width, height, durationMs, md5, description } = details;
  return (
    <>
      <Row label="Tạo lúc">{formatDateTime(createdTime)}</Row>
      {width !== null && height !== null && <Row label="Kích thước">{`${String(width)} × ${String(height)} px`}</Row>}
      {durationMs !== null && (
        <>
          <Row label="Độ dài">{formatDuration(durationMs)}</Row>
          <Row label="Tốc độ bit">{formatBitrate(size, durationMs)}, mạng cần nhanh hơn mức này để xem không khựng</Row>
        </>
      )}
      {description !== null && <Row label="Mô tả"><span className="whitespace-pre-wrap">{description}</span></Row>}
      {md5 !== null && <Row label="Mã MD5">{md5}</Row>}
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-anywhere tabular-nums select-text">{children}</dd>
    </>
  );
}
