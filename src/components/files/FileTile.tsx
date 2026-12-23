import { formatBytes } from '@/lib/format';
import type { DriveItem } from '@/types/drive';
import { FileIcon } from './FileIcon';
import { FileThumbnail } from './FileThumbnail';

/** Một ô trong dạng xem lưới: ảnh ở trên, tên và dung lượng ở dưới. */
export function FileTile({ item, onOpen }: { item: DriveItem; onOpen: () => void }) {
  return (
    <button
      type="button" onClick={onOpen} title={item.name} aria-label={item.name}
      className="flex size-full flex-col rounded-control text-left focus-visible:-outline-offset-2"
    >
      <span className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden bg-background">
        <FileThumbnail item={item} />
      </span>
      <span className="flex w-full shrink-0 items-center gap-2 border-t border-border px-3 py-2">
        <FileIcon item={item} size={16} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.name}</span>
          <span className="block text-xs text-muted-foreground tabular-nums">{formatBytes(item.size)}</span>
        </span>
      </span>
    </button>
  );
}
