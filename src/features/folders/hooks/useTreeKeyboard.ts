import { useCallback, useRef, type KeyboardEvent } from 'react';
import type { PlacedNode } from '../treeModel';

interface TreeActions {
  onActivate: (node: PlacedNode) => void;
  onExpand: (id: string, open: boolean) => void;
}

/** Bàn phím theo mẫu cây chuẩn của WAI-ARIA. */
export function useTreeKeyboard(nodes: PlacedNode[], { onActivate, onExpand }: TreeActions) {
  const elements = useRef(new Map<string, HTMLElement>());

  const register = useCallback((key: string, element: HTMLElement | null) => {
    if (element) elements.current.set(key, element); else elements.current.delete(key);
  }, []);

  const onKeyDown = (event: KeyboardEvent, placed: PlacedNode) => {
    const index = nodes.indexOf(placed);
    const { node } = placed;
    const folder = node.kind === 'item' && node.item.isFolder ? node : null;
    const focus = (target: PlacedNode | undefined) => {
      if (target) elements.current.get(target.node.key)?.focus();
    };
    const actions: Record<string, () => void> = {
      ArrowDown: () => { focus(nodes[index + 1]); },
      ArrowUp: () => { focus(nodes[index - 1]); },
      Home: () => { focus(nodes[0]); },
      End: () => { focus(nodes.at(-1)); },
      ArrowRight: () => {
        if (folder && !folder.expanded) onExpand(folder.key, true);
        else if (folder && folder.children.length > 0) focus(nodes[index + 1]);
      },
      ArrowLeft: () => {
        if (folder?.expanded === true && placed.depth > 0) onExpand(folder.key, false);
        else focus(nodes.find((candidate) => candidate.node.key === placed.parentKey));
      },
      Enter: () => { onActivate(placed); },
      ' ': () => { onActivate(placed); },
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };
  return { register, onKeyDown };
}
