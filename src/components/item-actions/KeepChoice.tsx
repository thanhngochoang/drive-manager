import { useId } from 'react';
import { FileIcon, FileSize } from '@/components/files';
import { formatCount } from '@/lib/format';
import type { DriveItem } from '@/types/drive';

interface KeepChoiceProps {
  folders: DriveItem[];
  keepId: string | undefined;
  onChange: (id: string) => void;
}

/** Chọn folder được giữ lại, cũng là chọn tên và chỗ nằm sau khi gộp. */
export function KeepChoice({ folders, keepId, onChange }: KeepChoiceProps) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Giữ lại folder nào?</legend>
      <div className="divide-y divide-border rounded-control border border-border">
        {folders.map((folder) => (
          <label key={folder.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-hover">
            <input
              type="radio" name={name} className="size-4 shrink-0 accent-primary" aria-label={`Giữ ${folder.name}`}
              checked={folder.id === keepId} onChange={() => { onChange(folder.id); }}
            />
            <FileIcon item={folder} />
            <span className="min-w-0 flex-1">
              <span className="block wrap-anywhere">{folder.name}</span>
              <span className="block text-xs wrap-anywhere text-muted-foreground">
                {folder.path.map((segment) => segment.name).join(' › ')}, {formatCount(folder.fileCount)} file
              </span>
            </span>
            <FileSize bytes={folder.size} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
