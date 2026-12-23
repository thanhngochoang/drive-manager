import { useEffect } from 'react';
import { useDriveService } from '@/services/DriveServiceContext';

const BACK_BUTTON = 3;
const FORWARD_BUTTON = 4;

/** Không đổi trang phía sau hộp thoại đang mở. */
export const isCovered = () => document.querySelector('[role="dialog"], [role="menu"]') !== null;

/** Nút lùi, tiến trên chuột; Alt + mũi tên; ⌘[ và ⌘] trên macOS. */
export function useBackShortcuts(step: (delta: -1 | 1) => void) {
  const service = useDriveService();
  useEffect(() => {
    const move = (delta: -1 | 1) => {
      if (!isCovered()) step(delta);
    };
    const onMouseUp = (event: MouseEvent) => {
      if (event.button !== BACK_BUTTON && event.button !== FORWARD_BUTTON) return;
      event.preventDefault();
      move(event.button === BACK_BUTTON ? -1 : 1);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const back = (event.altKey && event.key === 'ArrowLeft') || (event.metaKey && event.key === '[');
      const forward = (event.altKey && event.key === 'ArrowRight') || (event.metaKey && event.key === ']');
      const typing = event.target instanceof HTMLInputElement;
      if ((!back && !forward) || typing) return;
      event.preventDefault();
      move(back ? -1 : 1);
    };
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    const stop = service.onMouseNavigate((direction) => { move(direction === 'back' ? -1 : 1); });
    return () => {
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
      stop();
    };
  }, [service, step]);
}
