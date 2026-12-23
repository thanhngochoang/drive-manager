import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { DriveItem } from '@/types/drive';
import { useCanvasView } from '../hooks/useCanvasView';
import { useTreeKeyboard } from '../hooks/useTreeKeyboard';
import type { PlacedNode, TreeLayout } from '../treeModel';
import { TreeEdge } from './TreeEdge';
import { TreeNode } from './TreeNode';
import { TreeToolbar } from './TreeToolbar';

interface TreeCanvasProps {
  layout: TreeLayout;
  selectedKey: string | null;
  onActivate: (placed: PlacedNode) => void;
  onExpand: (id: string, open: boolean) => void;
  onCollapseAll: () => void;
  itemMenu: (item: DriveItem) => ReactNode;
}

export function TreeCanvas({ layout, selectedKey, onActivate, onExpand, onCollapseAll, itemMenu }: TreeCanvasProps) {
  const { nodes, edges, width, height } = layout;
  const view = useCanvasView();
  const { viewportRef, scale } = view;
  const keyboard = useTreeKeyboard(nodes, { onActivate, onExpand });
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const tabStop = nodes.some((placed) => placed.node.key === focusedKey) ? focusedKey : nodes[0]?.node.key;

  return (
    <div className="relative flex min-h-0 flex-1">
      <div
        ref={viewportRef} {...view.panHandlers}
        className={cn('min-w-0 flex-1 overflow-auto', view.dragging ? 'cursor-grabbing' : 'cursor-grab')}
      >
        <div style={{ width: width * scale, height: height * scale }}>
          <div
            role="tree" aria-label="Sơ đồ thư mục"
            className="relative origin-top-left" style={{ width, height, transform: `scale(${String(scale)})` }}
          >
            <svg width={width} height={height} aria-hidden="true" className="pointer-events-none absolute inset-0">
              {edges.map(({ key, from, to }) => <TreeEdge key={key} from={from} to={to} />)}
            </svg>
            {nodes.map((placed) => (
              <TreeNode
                key={placed.node.key} placed={placed}
                selected={placed.node.key === selectedKey} focusable={placed.node.key === tabStop}
                onActivate={onActivate} onKeyDown={keyboard.onKeyDown}
                onFocus={setFocusedKey} register={keyboard.register}
                menu={placed.node.kind === 'item' ? itemMenu(placed.node.item) : null}
              />
            ))}
          </div>
        </div>
      </div>
      <TreeToolbar
        scale={scale} onZoomIn={view.zoomIn} onZoomOut={view.zoomOut}
        onFit={() => { view.fit(width, height); }} onCollapseAll={onCollapseAll}
      />
    </div>
  );
}
