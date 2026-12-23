import {
  ArchiveIcon, FileIcon as GenericIcon, FileTextIcon, FolderIcon, ImageIcon, MusicNotesIcon, VideoCameraIcon,
  type Icon,
} from '@phosphor-icons/react';
import { createElement } from 'react';
import type { DriveItem } from '@/types/drive';

const BY_PREFIX: [string, Icon][] = [
  ['video/', VideoCameraIcon],
  ['image/', ImageIcon],
  ['audio/', MusicNotesIcon],
  ['text/', FileTextIcon],
];

function iconFor(mimeType: string): Icon {
  const match = BY_PREFIX.find(([prefix]) => mimeType.startsWith(prefix));
  if (match) return match[1];
  if (/zip|rar|7z|tar|compressed/.test(mimeType)) return ArchiveIcon;
  if (/pdf|document|sheet|presentation|word|excel/.test(mimeType)) return FileTextIcon;
  return GenericIcon;
}

export function FileIcon({ item, size = 20 }: { item: Pick<DriveItem, 'isFolder' | 'mimeType'>; size?: number }) {
  if (item.isFolder) {
    return <FolderIcon size={size} weight="fill" className="shrink-0 text-primary" aria-hidden="true" />;
  }
  return createElement(iconFor(item.mimeType), {
    size, className: 'shrink-0 text-muted-foreground', 'aria-hidden': true,
  });
}
