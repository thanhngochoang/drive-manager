import {
  ArrowsInLineVerticalIcon, CornersOutIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon,
} from '@phosphor-icons/react';
import { formatPercent } from '@/lib/format';
import { IconButton } from '@/ui/IconButton';

interface TreeToolbarProps {
  scale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onCollapseAll: () => void;
}

export function TreeToolbar({ scale, onZoomIn, onZoomOut, onFit, onCollapseAll }: TreeToolbarProps) {
  return (
    <div role="toolbar" aria-label="Điều khiển sơ đồ" className="absolute right-3 bottom-3 z-10 flex items-center gap-1 rounded-control border border-border bg-card p-1">
      <IconButton label="Thu nhỏ" icon={<MagnifyingGlassMinusIcon size={18} />} onClick={onZoomOut} />
      <span className="w-11 text-center text-xs text-muted-foreground tabular-nums">{formatPercent(scale)}</span>
      <IconButton label="Phóng to" icon={<MagnifyingGlassPlusIcon size={18} />} onClick={onZoomIn} />
      <IconButton label="Vừa màn hình" icon={<CornersOutIcon size={18} />} onClick={onFit} />
      <IconButton label="Thu gọn tất cả" icon={<ArrowsInLineVerticalIcon size={18} />} onClick={onCollapseAll} />
    </div>
  );
}
