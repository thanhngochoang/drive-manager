import { TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { errorText } from '@/lib/errors';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { Dialog } from '@/ui/Dialog';

interface EmptyTrashDialogProps {
  summary: string;
  pending: boolean;
  error: Error | null;
  onConfirm: () => void;
  onClose: () => void;
}

/** Thao tác xoá vĩnh viễn duy nhất của app, nên bắt buộc tích xác nhận. */
export function EmptyTrashDialog({ summary, pending, error, onConfirm, onClose }: EmptyTrashDialogProps) {
  const [understood, setUnderstood] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => { if (!open && !pending) onClose(); }}
      title="Dọn sạch thùng rác?"
      description={`${summary} sẽ bị xoá vĩnh viễn.`}
      footer={(
        <>
          <Button onClick={onClose} disabled={pending}>Huỷ</Button>
          <Button
            variant="destructive" icon={<TrashIcon size={16} aria-hidden="true" />}
            disabled={!understood} loading={pending} onClick={onConfirm}
          >
            Xoá vĩnh viễn
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <Alert tone="warning" title="Áp dụng cho toàn bộ thùng rác của Drive">
          Gồm cả những mục bạn đã xoá ở nơi khác, không chỉ bằng app này.
        </Alert>
        <div className="flex items-center gap-3">
          <Checkbox id="understood" checked={understood} onCheckedChange={setUnderstood} disabled={pending} />
          <label htmlFor="understood" className="cursor-pointer font-medium">Tôi hiểu không thể khôi phục</label>
        </div>
        {error && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
      </div>
    </Dialog>
  );
}
