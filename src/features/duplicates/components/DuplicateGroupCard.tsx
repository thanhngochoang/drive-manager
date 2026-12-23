import { FileSize } from '@/components/files';
import { formatCount } from '@/lib/format';
import type { DuplicateGroup } from '@/types/drive';
import { Card } from '@/ui/Card';
import type { DuplicateChoices } from '../hooks/useDuplicateChoices';
import { DuplicateFileRow } from './DuplicateFileRow';

interface DuplicateGroupCardProps {
  group: DuplicateGroup;
  choices: DuplicateChoices;
  onOpenFolder: (folderId: string) => void;
}

export function DuplicateGroupCard({ group, choices, onOpenFolder }: DuplicateGroupCardProps) {
  const { keepId, trashIds } = choices.choiceOf(group);
  const title = group.files[0]?.name ?? '';
  const newest = group.files.reduce<string | null>((latest, { modifiedTime }) => ((modifiedTime ?? '') > (latest ?? '') ? modifiedTime : latest), null);
  return (
    <Card role="group" aria-label={`Nhóm trùng ${title}`} className="overflow-hidden">
      <header className="flex h-10 items-center gap-2 px-4">
        <span className="min-w-0 truncate font-semibold">{title}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {formatCount(group.files.length)} bản, mỗi bản <FileSize bytes={group.size} />
        </span>
      </header>
      <ul>
        {group.files.map((file) => (
          <DuplicateFileRow
            key={file.id} file={file} kept={file.id === keepId} newest={newest !== null && file.modifiedTime === newest}
            selected={trashIds.has(file.id)} onOpenFolder={onOpenFolder}
            onKeep={() => { choices.keep(group, file.id); }}
            onToggle={() => { choices.toggle(group, file.id); }}
          />
        ))}
      </ul>
    </Card>
  );
}
