import { DownloadSimpleIcon, EyeSlashIcon, InfoIcon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EmptyState, ErrorState } from '@/components/feedback';
import { OpenInDriveButton } from '@/components/files';
import { useTransfers } from '@/components/transfers';
import { formatBytes, formatDate } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem, Preview } from '@/types/drive';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Spinner } from '@/ui/Spinner';
import { ImagePreview } from './ImagePreview';
import { useItemActions } from './itemActionsContext';
import { VideoPreview } from './VideoPreview';

const KEEP = 5 * 60 * 1000;

export function PreviewDialog({ item, onClose }: { item: DriveItem; onClose: () => void }) {
  const service = useDriveService();
  const client = useQueryClient();
  const { download } = useTransfers();
  const { showInfo } = useItemActions();
  const queryKey = queryKeys.preview(item.id);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey, queryFn: () => service.previewFile(item.id), staleTime: KEEP, gcTime: KEEP,
  });
  const close = () => {
    if (isFetching) void client.cancelQueries({ queryKey });
    void service.cancelPreview();
    onClose();
  };
  return (
    <Dialog
      open size="lg" onOpenChange={(open) => { if (!open) close(); }}
      title={item.name} description={`${formatBytes(item.size)}, sửa ${formatDate(item.modifiedTime)}`}
      footer={(
        <>
          <Button icon={<InfoIcon size={16} aria-hidden="true" />} onClick={() => { showInfo(item); }}>Thông tin</Button>
          <OpenInDriveButton id={item.id} name={item.name} />
          <Button
            icon={<DownloadSimpleIcon size={16} aria-hidden="true" />}
            onClick={() => { close(); download([item.id]); }}
          >
            Tải xuống
          </Button>
        </>
      )}
    >
      <div className="flex h-[60vh] flex-col">
        {data && <PreviewContent preview={data} id={item.id} name={item.name} />}
        {!data && isFetching && (
          <div role="status" className="m-auto flex items-center gap-3 text-muted-foreground"><Spinner />Đang mở bản xem trước…</div>
        )}
        {!data && !isFetching && error && <ErrorState error={error} onRetry={() => { void refetch(); }} />}
      </div>
    </Dialog>
  );
}

function PreviewContent({ preview, id, name }: { preview: Preview; id: string; name: string }) {
  switch (preview.kind) {
    case 'image': return <ImagePreview id={id} name={name} dataUrl={preview.dataUrl} lowRes={preview.lowRes} />;
    case 'text': return (
      <>
        <pre className="min-h-0 flex-1 overflow-auto rounded-control border border-border bg-background p-4 whitespace-pre-wrap wrap-anywhere select-text">
          {preview.text}
        </pre>
        {preview.truncated && <p className="pt-2 text-muted-foreground">Chỉ hiện phần đầu của file.</p>}
      </>
    );
    case 'video': return <VideoPreview id={id} name={name} />;
    case 'unavailable': return (
      <EmptyState icon={<EyeSlashIcon size={40} />} title="Không xem trước được loại file này" description="Tải xuống hoặc mở trên Drive để xem." />
    );
  }
}
