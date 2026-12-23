import { CaretRightIcon, FolderIcon } from '@phosphor-icons/react';
import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { PathSegment } from '@/types/drive';
import { Menu, MenuItem } from '@/ui/Menu';
import { Tooltip } from '@/ui/Tooltip';
import { collapsePath } from './collapsePath';

interface PathBreadcrumbProps {
  segments: PathSegment[];
  onSelect: (folderId: string) => void;
  /** Vị trí đang xem, hiện ở cuối và không bấm được */
  current?: string;
  /** Dòng nhỏ dưới tên file */
  compact?: boolean;
  maxVisible?: number;
}

const LINK = 'min-w-0 truncate rounded px-0.5 hover:text-primary hover:underline';

export function PathBreadcrumb({
  segments, onSelect, current, compact = false, maxVisible = 3,
}: PathBreadcrumbProps) {
  const { first, hidden, tail } = collapsePath(segments, maxVisible);
  const fullPath = [...segments.map((segment) => segment.name), current].filter(Boolean).join(' › ');

  const link = (segment: PathSegment) => (
    <Tooltip content={fullPath}>
      <button type="button" className={LINK} onClick={() => { onSelect(segment.id); }}>{segment.name}</button>
    </Tooltip>
  );
  const parts: { key: string; node: ReactNode }[] = [];
  if (first) parts.push({ key: first.id, node: link(first) });
  if (hidden.length > 0) parts.push({ key: 'hidden', node: <HiddenSegments segments={hidden} onSelect={onSelect} /> });
  for (const segment of tail) parts.push({ key: segment.id, node: link(segment) });
  if (current !== undefined) {
    parts.push({
      key: 'current',
      node: <span aria-current="location" title={fullPath} className="min-w-0 truncate px-0.5 font-medium text-foreground">{current}</span>,
    });
  }

  return (
    <nav aria-label="Vị trí" className={cn(
      'flex min-w-0 items-center gap-0.5 text-muted-foreground', compact ? 'text-xs' : 'text-sm',
    )}>
      {parts.map(({ key, node }, index) => (
        <Fragment key={key}>
          {index > 0 && <CaretRightIcon size={10} className="shrink-0" aria-hidden="true" />}
          {node}
        </Fragment>
      ))}
    </nav>
  );
}

function HiddenSegments({ segments, onSelect }: Pick<PathBreadcrumbProps, 'segments' | 'onSelect'>) {
  return (
    <Menu trigger={(
      <button type="button" aria-label={`Hiện ${String(segments.length)} folder bị ẩn`} className="shrink-0 rounded px-1 hover:bg-hover">
        …
      </button>
    )}>
      {segments.map((segment) => (
        <MenuItem
          key={segment.id}
          icon={<FolderIcon size={16} className="shrink-0" aria-hidden="true" />}
          onSelect={() => { onSelect(segment.id); }}
        >
          <span className="wrap-anywhere">{segment.name}</span>
        </MenuItem>
      ))}
    </Menu>
  );
}
