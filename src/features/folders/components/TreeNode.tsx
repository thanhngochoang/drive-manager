import { CaretDownIcon, CaretRightIcon, DotsThreeIcon, WarningCircleIcon } from '@phosphor-icons/react';
import type { KeyboardEvent, ReactNode } from 'react';
import { FileIcon } from '@/components/files';
import { cn } from '@/lib/cn';
import { formatBytes, formatCount } from '@/lib/format';
import { ContextMenu } from '@/ui/ContextMenu';
import { Spinner } from '@/ui/Spinner';
import { NODE_HEIGHT, NODE_WIDTH, type ItemNode, type MoreNode, type PlacedNode } from '../treeModel';

interface TreeNodeProps {
  placed: PlacedNode;
  selected: boolean;
  focusable: boolean;
  onActivate: (placed: PlacedNode) => void;
  onKeyDown: (event: KeyboardEvent, placed: PlacedNode) => void;
  onFocus: (key: string) => void;
  register: (key: string, element: HTMLElement | null) => void;
  /** Menu chuột phải */
  menu: ReactNode;
}

export function TreeNode({ placed, selected, focusable, onActivate, onKeyDown, onFocus, register, menu }: TreeNodeProps) {
  const { node, x, y, depth, position, siblings } = placed;
  const expanded = node.kind === 'item' && node.item.isFolder ? node.expanded : undefined;
  const element = (
    <div
      ref={(element) => { register(node.key, element); }}
      role="treeitem"
      aria-label={labelOf(node)}
      aria-level={depth + 1} aria-posinset={position} aria-setsize={siblings}
      aria-expanded={expanded} aria-selected={selected}
      tabIndex={focusable ? 0 : -1}
      onClick={() => { onActivate(placed); }}
      onKeyDown={(event) => { onKeyDown(event, placed); }}
      onFocus={() => { onFocus(node.key); }}
      style={{ left: x, top: y, width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={cn(
        'absolute flex flex-col justify-center gap-1.5 rounded-control border bg-card px-3 transition-colors duration-150',
        selected ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-border-control',
        node.kind === 'more' && 'border-dashed',
      )}
    >
      {node.kind === 'item' ? <ItemContent node={node} /> : <MoreContent node={node} />}
    </div>
  );
  return menu === null ? element : <ContextMenu menu={menu}>{element}</ContextMenu>;
}

function ItemContent({ node }: { node: ItemNode }) {
  const { item, share } = node;
  return (
    <>
      <span className="flex items-center gap-2">
        <FileIcon item={item} size={16} />
        <span className="min-w-0 flex-1 truncate font-medium" title={item.name}>{item.name}</span>
        {item.isFolder && <BranchIndicator node={node} />}
      </span>
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <span aria-hidden="true" className="h-1 flex-1 overflow-hidden rounded-full bg-border">
          <span className="block h-full bg-primary" style={{ width: `${String(share * 100)}%` }} />
        </span>
        <span className="tabular-nums">{formatBytes(item.size)}</span>
      </span>
    </>
  );
}

function BranchIndicator({ node }: { node: ItemNode }): ReactNode {
  if (node.loading) return <Spinner size={14} />;
  if (node.error !== null) return <WarningCircleIcon size={16} className="text-destructive-text" aria-hidden="true" />;
  const Caret = node.expanded ? CaretDownIcon : CaretRightIcon;
  return <Caret size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />;
}

function MoreContent({ node }: { node: MoreNode }) {
  return (
    <span className="flex items-center gap-2 text-muted-foreground">
      <DotsThreeIcon size={16} weight="bold" aria-hidden="true" />
      <span className="truncate tabular-nums">Còn {formatCount(node.count)} mục, {formatBytes(node.size)}</span>
    </span>
  );
}

function labelOf(node: ItemNode | MoreNode): string {
  if (node.kind === 'more') return `Còn ${formatCount(node.count)} mục, ${formatBytes(node.size)}. Bấm để hiện thêm`;
  const failed = node.error === null ? '' : '. Không tải được, bấm để thử lại';
  return `${node.item.name}, ${formatBytes(node.item.size)}${failed}`;
}
