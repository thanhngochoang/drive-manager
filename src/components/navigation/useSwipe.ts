import { useEffect, useEffectEvent, useState } from 'react';
import { useDriveService } from '@/services/DriveServiceContext';
import type { Swipe } from '@/types/drive';
import { watchSidewaysScroll } from './sidewaysScroll';
import { isCovered } from './useBackShortcuts';

type Direction = Swipe['direction'];

export interface Pull {
  direction: Direction;
  progress: number;
  /** false khi đã nhả tay và mũi tên đang thu về */
  held: boolean;
}

/** Theo dõi thao tác vuốt; chỉ chuyển trang khi kéo hết rồi nhả tay. */
export function useSwipe(canGo: (direction: Direction) => boolean, go: (direction: Direction) => void): Pull | null {
  const service = useDriveService();
  const [pull, setPull] = useState<Pull | null>(null);
  const allowed = useEffectEvent((direction: Direction) => canGo(direction) && !isCovered());
  const finish = useEffectEvent(go);
  useEffect(() => {
    const sideways = watchSidewaysScroll();
    // Một khi bị chặn thì chặn đến lúc nhả tay, để mũi tên không bật ra giữa chừng
    let blocked = false;
    const hide = () => { setPull((current) => current && { ...current, progress: 0, held: false }); };
    const stop = service.onSwipe((swipe) => {
      const { direction } = swipe;
      if (!blocked && (sideways.isRecent() || !allowed(direction))) {
        blocked = true;
        hide();
      }
      if (swipe.phase === 'move') {
        if (!blocked) setPull({ direction, progress: swipe.progress, held: true });
        return;
      }
      if (!blocked && swipe.completed) finish(direction);
      blocked = false;
      hide();
    });
    return () => { stop(); sideways.stop(); };
  }, [service]);
  return pull;
}
