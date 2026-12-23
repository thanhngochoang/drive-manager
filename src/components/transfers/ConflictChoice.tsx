import type { ConflictPolicy } from '@/types/drive';
import { SegmentedControl } from '@/ui/SegmentedControl';

const OPTIONS = [{ value: 'keepNewer', label: 'Giữ bản mới hơn' }, { value: 'keepBoth', label: 'Giữ cả hai' }] as const;

const EXPLAIN: Record<ConflictPolicy, string> = {
  keepNewer: 'Bản trên máy mới hơn thì thay bản trên Drive, cũ hơn thì không tải lên. Nên chọn Giữ cả hai nếu ảnh từ nhiều máy có thể trùng tên.',
  keepBoth: 'Hai file cùng tên nằm cạnh nhau trên Drive, không file nào bị đổi tên hay mất.',
};

export function ConflictChoice({ value, onChange }: { value: ConflictPolicy; onChange: (value: ConflictPolicy) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground">Folder trùng tên được gộp vào nhau. File giống hệt nội dung không tải lại.</p>
      <SegmentedControl label="Trùng tên, khác nội dung" value={value} options={OPTIONS} onChange={onChange} />
      <p className="min-h-10 text-xs text-muted-foreground">{EXPLAIN[value]}</p>
    </div>
  );
}
