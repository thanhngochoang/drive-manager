import { ArrowLeftIcon, ArrowRightIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/cn';
import { useNavigation } from './navigationContext';
import { useSwipe } from './useSwipe';

/** Nửa hình tròn có mũi tên kéo ra từ mép cửa sổ theo ngón tay. Đổi màu khi đã kéo hết, tức là nhả tay sẽ chuyển trang. */
export function SwipeIndicator() {
  const { canGoBack, canGoForward, back, forward } = useNavigation();
  const pull = useSwipe(
    (direction) => (direction === 'back' ? canGoBack : canGoForward),
    (direction) => { if (direction === 'back') back(); else forward(); },
  );
  if (pull === null) return null;
  const { direction, progress, held } = pull;
  const isBack = direction === 'back';
  const Arrow = isBack ? ArrowLeftIcon : ArrowRightIcon;
  const hidden = (1 - progress) * (isBack ? -100 : 100);
  return (
    <div
      key={direction} aria-hidden="true" data-testid="swipe-indicator" data-ready={progress >= 1}
      style={{ transform: `translate(${String(hidden)}%, -50%)` }}
      className={cn(
        'pointer-events-none fixed top-1/2 z-50 flex h-24 w-12 items-center justify-center border shadow-overlay',
        isBack ? 'left-0 rounded-r-full border-l-0 pr-1.5' : 'right-0 rounded-l-full border-r-0 pl-1.5',
        progress >= 1 ? 'border-primary bg-primary text-on-primary' : 'border-border-control bg-card text-foreground',
        held ? 'transition-colors duration-150' : 'transition-transform duration-200 ease-out motion-reduce:transition-none',
      )}
    >
      <Arrow size={22} weight="bold" />
    </div>
  );
}
