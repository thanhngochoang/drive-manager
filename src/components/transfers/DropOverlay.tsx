import { UploadSimpleIcon } from '@phosphor-icons/react';
import { formatCount } from '@/lib/format';

export function DropOverlay({ count }: { count: number }) {
  return (
    <div className="animate-fade pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-scrim p-6">
      <div className="flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-primary bg-card px-12 py-10 text-center">
        <UploadSimpleIcon size={40} className="text-primary" aria-hidden="true" />
        <p className="text-base font-semibold">Thả để tải {formatCount(count)} mục lên Drive</p>
        <p className="text-muted-foreground">Bạn chọn folder lưu ở bước sau.</p>
      </div>
    </div>
  );
}
