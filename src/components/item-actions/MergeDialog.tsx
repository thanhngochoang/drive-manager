import { FileIcon } from '@/components/files';
import { errorText } from '@/lib/errors';
import { formatCount } from '@/lib/format';
import type { MergePreview } from '@/types/drive';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Skeleton } from '@/ui/Skeleton';
import { KeepChoice } from './KeepChoice';
import type { MergeFlow } from './useMergeFlow';

export function MergeDialog({ flow }: { flow: MergeFlow }) {
  const { folders, preview, error } = flow;
  if (!flow.isOpen) return null;
  const chosen = folders.length > 1;
  const nothing = preview?.groupCount === 0;
  return (
    <Dialog
      open onOpenChange={(open) => { if (!open) flow.close(); }}
      title={chosen ? `Gộp ${formatCount(folders.length)} folder thành một?` : nothing ? 'Không có folder trùng tên' : 'Gộp các folder trùng tên?'}
      description={error !== null ? 'Chưa có gì thay đổi trên Drive.' : chosen
        ? 'Mọi thứ được chuyển vào folder bạn giữ lại.'
        : summary(folders[0]?.name, preview)}
      footer={nothing || error !== null
        ? <Button onClick={flow.close}>Đóng</Button>
        : (
          <>
            <Button onClick={flow.close}>Huỷ</Button>
            <Button variant="primary" onClick={flow.confirm} disabled={preview === null || flow.isFetching}>Gộp folder</Button>
          </>
        )}
    >
      <div className="flex flex-col gap-4">
        {error !== null && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
        {error === null && chosen && <KeepChoice folders={folders} keepId={flow.keepId} onChange={flow.keep} />}
        {error === null && preview === null && <Skeleton className="h-24" />}
        {error === null && preview !== null && !nothing && <PreviewContent preview={preview} chosen={chosen} auto={folders.length === 1} />}
      </div>
    </Dialog>
  );
}

function summary(name: string | undefined, preview: MergePreview | null): string {
  if (preview === null) return 'Đang tìm các folder trùng tên…';
  if (preview.groupCount === 0) return `Đã tìm các folder cùng tên nằm cạnh ${name ?? ''} và ở bên trong. Muốn gộp folder khác tên, hãy chọn các folder đó rồi bấm Gộp.`;
  return `${formatCount(preview.groupCount + preview.removedCount)} folder sẽ còn ${formatCount(preview.groupCount)}.`;
}

function PreviewContent({ preview, chosen, auto }: { preview: MergePreview; chosen: boolean; auto: boolean }) {
  const { groups, groupCount, removedCount, moveCount, copyCount, sharedCount } = preview;
  // Nhóm đầu là các folder đã chọn, đã hiện ở phần chọn folder giữ lại
  const shown = chosen ? groups.slice(1) : groups;
  const hidden = groupCount - groups.length;
  return (
    <div className="flex flex-col gap-3">
      {shown.length > 0 && (
        <>
          {chosen && <p>Các folder con trùng tên bên trong cũng được gộp:</p>}
          <ul aria-label="Các folder sẽ gộp" className="divide-y divide-border rounded-control border border-border">
            {shown.map(({ folder, count }) => (
              <li key={folder.id} className="flex items-center gap-3 px-3 py-2">
                <FileIcon item={folder} />
                <div className="min-w-0 flex-1">
                  <p className="wrap-anywhere">{folder.name}</p>
                  <p className="text-xs wrap-anywhere text-muted-foreground">{folder.path.map((segment) => segment.name).join(' › ')}</p>
                </div>
                <span className="whitespace-nowrap tabular-nums">{formatCount(count)} folder</span>
              </li>
            ))}
            {hidden > 0 && <li className="px-3 py-2 text-muted-foreground">và {formatCount(hidden)} tên khác</li>}
          </ul>
        </>
      )}
      {sharedCount > 0 && (
        <Alert tone="warning" title={`Có ${formatCount(sharedCount)} folder đang chia sẻ`}>
          Sau khi gộp, mọi thứ theo cài đặt chia sẻ của folder được giữ lại. Có người có thể xem thêm hoặc mất quyền xem.
        </Alert>
      )}
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Chuyển {formatCount(moveCount)} mục vào folder được giữ lại{auto ? ', là folder có nhiều mục nhất.' : '.'}</li>
        {copyCount > 0 && <li>Đưa {formatCount(copyCount)} file trùng tên và giống hệt nội dung vào thùng rác.</li>}
        <li>File trùng tên nhưng khác nội dung được giữ cả hai.</li>
        <li>Đưa {formatCount(removedCount)} folder cũ đã trống vào thùng rác. Không hoàn tác được trong app.</li>
      </ul>
    </div>
  );
}
