import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';

const MAX_SCALE = 8;
const STEP = 1.5;
const DOUBLE_CLICK_SCALE = 3;

const clamp = (scale: number) => Math.min(MAX_SCALE, Math.max(1, scale));

interface Point { clientX: number; clientY: number }

/** Mức 1 là vừa khung. Phần đang xem khi phóng to dùng thanh cuộn thật của trình duyệt. */
export function useImageZoom() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  /** Điểm trên ảnh cần giữ nguyên chỗ sau khi đổi cỡ, tính theo tỉ lệ */
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);

  const zoom = useCallback((change: (scale: number) => number, point?: Point) => {
    const viewport = viewportRef.current;
    if (viewport === null) return;
    const box = viewport.getBoundingClientRect();
    const x = point ? point.clientX - box.left : viewport.clientWidth / 2;
    const y = point ? point.clientY - box.top : viewport.clientHeight / 2;
    anchor.current = {
      x, y, left: (viewport.scrollLeft + x) / viewport.scrollWidth, top: (viewport.scrollTop + y) / viewport.scrollHeight,
    };
    setScale((current) => clamp(change(current)));
  }, []);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null || anchor.current === null) return;
    const { x, y, left, top } = anchor.current;
    viewport.scrollLeft = left * viewport.scrollWidth - x;
    viewport.scrollTop = top * viewport.scrollHeight - y;
  }, [scale]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoom((current) => current * Math.exp(-event.deltaY / 200), event);
    };
    // Trên macOS, chụm hai ngón gửi sự kiện riêng của WebKit thay cho cuộn kèm Ctrl
    let last = 1;
    const onPinchStart = (event: Event) => { event.preventDefault(); last = 1; };
    const onPinch = (event: Event) => {
      event.preventDefault();
      const pinch = event as Event & Point & { scale: number };
      const ratio = pinch.scale / last;
      last = pinch.scale;
      zoom((current) => current * ratio, pinch);
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    viewport.addEventListener('gesturestart', onPinchStart);
    viewport.addEventListener('gesturechange', onPinch);
    return () => {
      viewport.removeEventListener('wheel', onWheel);
      viewport.removeEventListener('gesturestart', onPinchStart);
      viewport.removeEventListener('gesturechange', onPinch);
    };
  }, [zoom]);

  const zoomIn = () => { zoom((current) => current * STEP); };
  const zoomOut = () => { zoom((current) => current / STEP); };
  const fit = () => { zoom(() => 1); };
  const stop = () => { drag.current = null; setDragging(false); };
  return {
    viewportRef, scale, dragging, zoomIn, zoomOut, fit, canZoomIn: scale < MAX_SCALE, canZoomOut: scale > 1,
    handlers: {
      onDoubleClick: (event: MouseEvent) => { zoom((current) => (current > 1 ? 1 : DOUBLE_CLICK_SCALE), event); },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === '+' || event.key === '=') zoomIn();
        if (event.key === '-') zoomOut();
        if (event.key === '0') fit();
      },
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        // Cảm ứng thì để trình duyệt tự cuộn
        if (event.button !== 0 || event.pointerType === 'touch' || scale === 1) return;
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
