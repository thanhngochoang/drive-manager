import { FileIcon, FileSize } from '@/components/files';
import { errorText } from '@/lib/errors';
import { formatBytes, formatCount } from '@/lib/format';
import type { DriveItem, TrashPreview } from '@/types/drive';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Skeleton } from '@/ui/Skeleton';
import { TrashButton } from './TrashButton';
import type { TrashFlow } from './useTrashFlow';

const MAX_LISTED = 50;

export function ConfirmTrashDialog({ flow }: { flow: TrashFlow }) {
  const { preview, error } = flow;
  const summary = preview === null
    ? 'Đang kiểm tra các mục đã chọn…'
    : `${formatCount(preview.items.length)} mục, ${formatBytes(preview.totalSize)}. Bạn có thể khôi phục trong 30 ngày.`;
  return (
    <Dialog
      open={flow.open}
      onOpenChange={(open) => { if (!open) flow.cancel(); }}
      title="Chuyển vào thùng rác?"
      description={summary}
      footer={(
        <>
          <Button onClick={flow.cancel}>Huỷ</Button>
          <TrashButton onClick={flow.confirm} disabled={preview === null || preview.items.length === 0} />
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {error !== null && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
        {preview === null
          ? error === null && <Skeleton className="h-24" />
          : <PreviewContent preview={preview} />}
      </div>
    </Dialog>
  );
}

function PreviewContent({ preview }: { preview: TrashPreview }) {
  const { items, folderCount, sharedCount } = preview;
  return (
    <>
      {folderCount > 0 && (
        <Alert tone="warning" title={`Có ${formatCount(folderCount)} folder`}>
          Mọi thứ của bạn bên trong cũng vào thùng rác.
        </Alert>
      )}
      {sharedCount > 0 && (
        <Alert tone="warning" title={`Có ${formatCount(sharedCount)} mục đang chia sẻ`}>
          Người khác sẽ mất quyền truy cập khi mục bị xoá hẳn.
        </Alert>
      )}
      <ul aria-label="Các mục sẽ xoá" className="divide-y divide-border rounded-control border border-border">
        {items.slice(0, MAX_LISTED).map((item) => <PreviewRow key={item.id} item={item} />)}
        {items.length > MAX_LISTED && (
          <li className="px-3 py-2 text-muted-foreground">và {formatCount(items.length - MAX_LISTED)} mục khác</li>
        )}
      </ul>
    </>
  );
}

function PreviewRow({ item }: { item: DriveItem }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <FileIcon item={item} />
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere">{item.name}</p>
        <p className="text-xs wrap-anywhere text-muted-foreground">{item.path.map((segment) => segment.name).join(' › ')}</p>
      </div>
      <FileSize bytes={item.size} />
    </li>
  );
}
