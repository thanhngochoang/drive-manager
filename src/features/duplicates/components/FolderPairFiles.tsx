import { useItemActions } from '@/components/item-actions';
import { formatBytes, formatCount } from '@/lib/format';
import type { FolderPair } from '../folderPairs';

const SHOWN = 200;

/** Danh sách để xem nhanh; muốn chọn từng bản thì dùng kiểu nhóm theo file. */
export function FolderPairFiles({ pair }: { pair: FolderPair }) {
  const { preview } = useItemActions();
  const hidden = pair.groups.length - SHOWN;
  return (
    <ul className="max-h-60 overflow-y-auto border-t border-border px-4 py-2">
      {pair.groups.slice(0, SHOWN).map(({ key, size, files: [file] }) => file && (
        <li key={key} className="flex h-7 items-center gap-4">
          <button type="button" title={file.name} onClick={() => { preview(file); }}
            className="min-w-0 truncate rounded hover:text-primary hover:underline">
            {file.name}
          </button>
          <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{formatBytes(size)}</span>
        </li>
      ))}
      {hidden > 0 && <li className="py-1 text-muted-foreground">và {formatCount(hidden)} file khác</li>}
    </ul>
  );
}
