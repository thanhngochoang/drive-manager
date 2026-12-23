import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';
import { useScrollMemory } from '@/components/navigation';
import type { FolderPair } from '../folderPairs';
import type { DuplicateChoices } from '../hooks/useDuplicateChoices';
import { FolderPairCard } from './FolderPairCard';

interface FolderPairListProps {
  pairs: FolderPair[];
  choices: DuplicateChoices;
  onOpenFolder: (folderId: string) => void;
}

const CARD = 154;
const GAP = 12;

export function FolderPairList({ pairs, choices, onOpenFolder }: FolderPairListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { initialOffset, onScroll } = useScrollMemory('folder-pairs');
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: pairs.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => CARD,
    getItemKey: (index) => pairs[index]?.key ?? index,
    gap: GAP,
    overscan: 3,
    initialOffset,
  });
  return (
    <div ref={scrollRef} onScroll={onScroll} className="min-h-60 flex-1 overflow-y-auto">
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ index, key, start }) => {
          const pair = pairs[index];
          return pair && (
            // Chiều cao đổi khi mở danh sách file nên phải đo
            <div key={key} ref={virtualizer.measureElement} data-index={index}
              className="absolute inset-x-0 top-0" style={{ transform: `translateY(${String(start)}px)` }}>
              <FolderPairCard pair={pair} choices={choices} onOpenFolder={onOpenFolder} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
