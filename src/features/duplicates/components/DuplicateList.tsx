import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef, type ReactNode } from 'react';
import { useScrollMemory } from '@/components/navigation';
import type { DuplicateGroup } from '@/types/drive';

interface DuplicateListProps {
  /** Tên để nhớ vị trí cuộn */
  name: string;
  groups: DuplicateGroup[];
  renderGroup: (group: DuplicateGroup) => ReactNode;
  onEndReached?: () => void;
}

const HEADER = 40;
const ROW = 56;
const BORDER = 2;
const GAP = 12;
const OVERSCAN = 3;

export function DuplicateList({ name, groups, renderGroup, onEndReached }: DuplicateListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { initialOffset, onScroll } = useScrollMemory(name);
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: groups.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => HEADER + BORDER + (groups[index]?.files.length ?? 0) * ROW,
    getItemKey: (index) => groups[index]?.key ?? index,
    gap: GAP,
    overscan: OVERSCAN,
    initialOffset,
  });
  const visible = virtualizer.getVirtualItems();
  const lastIndex = visible.at(-1)?.index ?? 0;
  useEffect(() => {
    if (lastIndex >= groups.length - OVERSCAN) onEndReached?.();
  }, [lastIndex, groups.length, onEndReached]);

  // Số file trong nhóm đổi sau khi xoá thì tính lại chiều cao
  useEffect(() => { virtualizer.measure(); }, [groups, virtualizer]);

  return (
    <div ref={scrollRef} onScroll={onScroll} className="min-h-60 flex-1 overflow-y-auto">
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {visible.map(({ index, key, start }) => {
          const group = groups[index];
          return group && (
            <div key={key} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${String(start)}px)` }}>
              {renderGroup(group)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
