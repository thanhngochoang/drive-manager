import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { errorText } from '@/lib/errors';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem } from '@/types/drive';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Input';
import { useToast } from '@/ui/Toast';

/** Vị trí dấu chấm trước phần đuôi; folder và file không có đuôi thì là hết tên. */
function stemLength({ name, isFolder }: DriveItem): number {
  const dot = name.lastIndexOf('.');
  return isFolder || dot <= 0 ? name.length : dot;
}

export function RenameDialog({ item, onClose }: { item: DriveItem; onClose: () => void }) {
  const service = useDriveService();
  const client = useQueryClient();
  const toast = useToast();
  const formId = useId();
  const [name, setName] = useState(item.name);
  const wanted = name.trim();
  const extension = item.name.slice(stemLength(item));
  const rename = useMutation({
    mutationFn: () => service.renameItem(item.id, wanted),
    onSuccess: async (renamed) => {
      onClose();
      toast({ tone: 'success', title: `Đã đổi tên thành ${renamed.name}` });
      await client.invalidateQueries({ queryKey: queryKeys.drive });
    },
  });
  const unchanged = wanted === '' || wanted === item.name;
  return (
    <Dialog
      open onOpenChange={(open) => { if (!open && !rename.isPending) onClose(); }}
      title={item.isFolder ? 'Đổi tên folder' : 'Đổi tên file'}
      description={item.path.map((segment) => segment.name).join(' › ')}
      footer={(
        <>
          <Button disabled={rename.isPending} onClick={onClose}>Huỷ</Button>
          <Button type="submit" form={formId} variant="primary" loading={rename.isPending} disabled={unchanged}>Đổi tên</Button>
        </>
      )}
    >
      <form
        id={formId} className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!unchanged && !rename.isPending) rename.mutate();
        }}
      >
        <Input
          label="Tên mới" data-autofocus autoComplete="off" spellCheck={false}
          value={name} onChange={(event) => { setName(event.target.value); }}
          onFocus={({ target }) => {
            // Đợi một nhịp, vì Radix chọn cả ô ngay sau khi trả focus về hộp thoại
            requestAnimationFrame(() => { target.setSelectionRange(0, stemLength(item)); });
          }}
        />
        {wanted !== '' && !wanted.endsWith(extension) && (
          <Alert tone="warning" title={`Tên mới không còn đuôi ${extension}`}>Máy có thể không biết mở file này bằng ứng dụng nào.</Alert>
        )}
        {item.synced && (
          <Alert tone="warning" title="Có vẻ đang đồng bộ với một máy tính">Nếu máy đó vẫn chạy Google Drive cho máy tính, tên trên máy đó cũng đổi theo.</Alert>
        )}
        {rename.error && <Alert tone="error" title={errorText(rename.error).title}>{errorText(rename.error).help}</Alert>}
      </form>
    </Dialog>
  );
}
