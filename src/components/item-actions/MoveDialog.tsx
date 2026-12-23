import { FolderPickerDialog } from '@/components/folder-picker';
import { formatCount } from '@/lib/format';
import { Alert } from '@/ui/Alert';
import { isOutside, type MoveFlow } from './useMoveFlow';

export function MoveDialog({ flow }: { flow: MoveFlow }) {
  const { items } = flow;
  const [first] = items ?? [];
  if (!items || !first) return null;
  const parents = new Set(items.map((item) => item.path.at(-1)?.id ?? 'root'));
  const synced = items.some((item) => item.synced);
  const foreign = items.filter((item) => isOutside(item) && !item.synced).length;
  const hasFolder = items.some((item) => item.isFolder && isOutside(item));
  const [parent] = parents;
  return (
    <FolderPickerDialog
      title={items.length === 1 ? `Chuyển ${first.name}` : `Chuyển ${formatCount(items.length)} mục`}
      description="Mở folder bạn muốn chuyển đến, rồi bấm Chuyển vào đây."
      confirmLabel="Chuyển vào đây"
      startId="root"
      currentId={parents.size === 1 ? parent : undefined}
      blockedIds={items.map((item) => item.id)}
      notice={(synced || foreign > 0) && (
        <div className="flex flex-col gap-3">
          {synced && (
            <Alert tone="warning" title="Có vẻ là folder đồng bộ từ máy tính">
              Nếu máy đó vẫn chạy Google Drive cho máy tính, file chuyển đi có thể bị xoá khỏi máy đó. Hãy ngắt đồng bộ folder này trên máy đó trước.
            </Alert>
          )}
          {foreign > 0 && (
            <Alert tone="warning" title="Đang nằm trong folder của người khác">
              {formatCount(foreign)} mục sẽ rời khỏi folder đó. Người chỉ xem được nhờ folder đó có thể mất quyền xem.
            </Alert>
          )}
          <p className="text-muted-foreground">
            Không hoàn tác được trong app.
            {hasFolder && ' Nếu Google không cho chuyển cả folder, app sẽ chuyển các mục bên trong sang folder cùng tên ở nơi đến, chưa có thì tạo mới. Folder mới không giữ cài đặt chia sẻ của folder cũ.'}
          </p>
        </div>
      )}
      pending={false} error={null} onConfirm={flow.confirm} onClose={flow.cancel}
    />
  );
}
