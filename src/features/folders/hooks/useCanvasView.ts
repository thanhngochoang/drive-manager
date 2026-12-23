import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

const MIN_SCALE = 0.25;
const MAX_SCALE = 2;
const STEP = 1.2;

const clamp = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

/** Phóng to, thu nhỏ và kéo để di chuyển; phần cuộn dùng thanh cuộn thật của trình duyệt. */
export function useCanvasView() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setScale((current) => clamp(current * Math.exp(-event.deltaY / 300)));
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => { viewport.removeEventListener('wheel', onWheel); };
  }, []);

  const fit = useCallback((width: number, height: number) => {
    const viewport = viewportRef.current;
    if (viewport === null) return;
    setScale(clamp(Math.min(1, viewport.clientWidth / width, viewport.clientHeight / height)));
    viewport.scrollTo({ left: 0, top: 0 });
  }, []);

  const stop = () => { drag.current = null; setDragging(false); };
  return {
    viewportRef, scale, dragging, fit,
    zoomIn: () => { setScale((current) => clamp(current * STEP)); },
    zoomOut: () => { setScale((current) => clamp(current / STEP)); },
    panHandlers: {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        const onNode = (event.target as Element).closest('[role="treeitem"]') !== null;
        if (event.button !== 0 || onNode) return;
        const { scrollLeft: left, scrollTop: top } = event.currentTarget;
        drag.current = { x: event.clientX, y: event.clientY, left, top };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        if (drag.current === null) return;
        event.currentTarget.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
        event.currentTarget.scrollTop = drag.current.top - (event.clientY - drag.current.y);
      },
      onPointerUp: stop,
      onPointerCancel: stop,
    },
  };
}

export type CanvasView = ReturnType<typeof useCanvasView>;
