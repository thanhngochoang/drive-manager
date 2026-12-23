import { CheckIcon } from '@phosphor-icons/react';
import { FileDate, FileNameCell, FileSize } from '@/components/files';
import { ItemMenu } from '@/components/item-actions';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import { formatCount } from '@/lib/format';
import type { DriveItem, DuplicateGroup } from '@/types/drive';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Checkbox } from '@/ui/Checkbox';
import { ContextMenu } from '@/ui/ContextMenu';
import type { DuplicateChoices } from '../hooks/useDuplicateChoices';

interface SameNameCardProps {
  group: DuplicateGroup;
  choices: DuplicateChoices;
  busy: boolean;
  onOpenFolder: (folderId: string) => void;
}

/** Các folder cùng tên trong một folder: một cái được giữ, những cái được tick sẽ dồn vào đó. */
export function SameNameCard({ group, choices, busy, onOpenFolder }: SameNameCardProps) {
  const { keepId, trashIds } = choices.choiceOf(group);
  const [first] = group.files;
  if (!first) return null;
  const others = group.files.length - 1;
  const ticked = group.files.filter((folder) => folder.id !== keepId && trashIds.has(folder.id)).length;
  return (
    <Card role="group" aria-label={`Folder trùng ${first.name}`} className="overflow-hidden">
      <header className="flex h-10 items-center gap-4 px-4">
        <Checkbox
          label={`Chọn cả nhóm ${first.name}`} disabled={busy}
          checked={ticked === others ? true : ticked > 0 && 'indeterminate'}
          onCheckedChange={(checked) => { choices.toggleGroup(group, checked); }}
        />
        <span className="shrink truncate font-semibold" title={first.name}>{first.name}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">{formatCount(group.files.length)} folder</span>
        <div className="min-w-0 flex-1"><PathBreadcrumb segments={first.path} onSelect={onOpenFolder} compact /></div>
      </header>
      <ul>
        {group.files.map((folder) => (
          <SameNameRow
            key={folder.id} folder={folder} kept={folder.id === keepId} selected={trashIds.has(folder.id)} busy={busy}
            onKeep={() => { choices.keep(group, folder.id); }} onToggle={() => { choices.toggle(group, folder.id); }}
            onOpen={() => { onOpenFolder(folder.id); }}
          />
        ))}
      </ul>
    </Card>
  );
}

interface SameNameRowProps {
  folder: DriveItem;
  kept: boolean;
  selected: boolean;
  busy: boolean;
  onKeep: () => void;
  onToggle: () => void;
  onOpen: () => void;
}

function SameNameRow({ folder, kept, selected, busy, onKeep, onToggle, onOpen }: SameNameRowProps) {
  const detail = `${formatCount(folder.fileCount)} file`;
  return (
    <ContextMenu menu={<ItemMenu items={[folder]} />}>
      <li className="grid h-14 grid-cols-[24px_minmax(0,1fr)_72px_88px_112px] items-center gap-4 border-t border-border px-4">
        <span title={kept ? 'Folder này được giữ lại' : undefined} className="flex">
          <Checkbox label={`Gộp ${folder.name}, ${detail}`} checked={selected && !kept} disabled={kept || busy} onCheckedChange={onToggle} />
        </span>
        <FileNameCell item={folder} onOpen={onOpen} detail={detail} />
        <span className="text-right"><FileSize bytes={folder.size} /></span>
        <FileDate iso={folder.modifiedTime} />
        <span className="flex justify-center">
          {kept
            ? <Badge tone="success" icon={<CheckIcon size={12} weight="bold" aria-hidden="true" />}>Giữ lại</Badge>
            : <Button variant="ghost" className="px-2" disabled={busy} aria-label={`Giữ ${folder.name}, ${detail}`} onClick={onKeep}>Giữ folder này</Button>}
        </span>
      </li>
    </ContextMenu>
  );
}
