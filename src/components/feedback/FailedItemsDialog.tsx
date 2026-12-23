import { errorText } from '@/lib/errors';
import type { FailedItem } from '@/types/drive';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';

interface FailedItemsDialogProps {
  items: FailedItem[];
  onClose: () => void;
  title: string;
  description?: string;
}

export function FailedItemsDialog({
  items, onClose, title, description = 'Các mục này vẫn ở nguyên chỗ cũ và đã được ghi vào Nhật ký lỗi trong menu tài khoản.',
}: FailedItemsDialogProps) {
  return (
    <Dialog
      open={items.length > 0}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={title} description={description}
      footer={<Button variant="primary" onClick={onClose}>Đã hiểu</Button>}
    >
      <ul className="divide-y divide-border rounded-control border border-border">
        {items.map(({ id, name, error }) => (
          <li key={id} className="px-3 py-2">
            <p className="font-medium wrap-anywhere">{name}</p>
            <p className="text-muted-foreground">{errorText(error).title}. {errorText(error).help}</p>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
