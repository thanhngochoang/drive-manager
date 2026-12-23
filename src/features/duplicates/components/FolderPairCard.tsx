import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import { cn } from '@/lib/cn';
import { formatBytes, formatCount } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { keptSide, removable, type FolderPair, type Side } from '../folderPairs';
import type { DuplicateChoices } from '../hooks/useDuplicateChoices';
import { FolderPairFiles } from './FolderPairFiles';

interface FolderPairCardProps {
  pair: FolderPair;
  choices: DuplicateChoices;
  onOpenFolder: (folderId: string) => void;
}

export function FolderPairCard({ pair, choices, onOpenFolder }: FolderPairCardProps) {
  const [open, setOpen] = useState(false);
  const kept = keptSide(pair, choices.choices);
  const names = pair.folders.map((path) => path.at(-1)?.name ?? '');
  const title = pair.sameFolder ? `Trùng trong ${names[0] ?? ''}` : names.join(' và ');
  const sides: Side[] = pair.sameFolder ? [0] : [0, 1];
  return (
    <Card role="group" aria-label={title} className="overflow-hidden">
      <header className="flex h-10 items-center gap-2 px-4">
        <span className="min-w-0 truncate font-semibold" title={title}>{title}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">{formatCount(pair.groups.length)} file trùng</span>
        <Button variant="ghost" className="ml-auto h-8 px-2" aria-expanded={open} onClick={() => { setOpen(!open); }}
          icon={<CaretDownIcon size={14} aria-hidden="true" className={cn('transition-transform duration-150', open && 'rotate-180')} />}>
          Xem file
        </Button>
      </header>
      {open && <FolderPairFiles pair={pair} />}
      {sides.map((side) => {
        const { count, size } = removable(pair, side);
        const active = kept === side;
        const target = pair.sameFolder ? 'bản thừa' : `file ở ${names[side === 0 ? 1 : 0] ?? ''}`;
        const keep = pair.sameFolder ? 'Giữ tên ngắn nhất' : 'Giữ folder này';
        return (
          <div key={side} className={cn('flex min-h-14 items-center gap-4 border-t border-border px-4 py-2', active && 'bg-selected')}>
            <div className="min-w-0 flex-1">
              <PathBreadcrumb segments={pair.folders[side]} onSelect={onOpenFolder} />
              <span className="block truncate px-0.5 text-xs text-muted-foreground tabular-nums">
                {count > 0 ? `Dọn ${formatCount(count)} ${target}, ${formatBytes(size)}` : 'Bạn không có quyền xoá các bản còn lại'}
              </span>
            </div>
            <Button
              aria-pressed={active} aria-label={pair.sameFolder ? undefined : `Giữ folder ${names[side] ?? ''}`} disabled={count === 0}
              icon={active ? <CheckIcon size={14} weight="bold" aria-hidden="true" /> : undefined}
              onClick={() => { choices.keepFolder(pair, side); }}
            >
              {active ? 'Đang giữ' : keep}
            </Button>
          </div>
        );
      })}
    </Card>
  );
}
