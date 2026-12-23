import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { IconButton } from '@/ui/IconButton';
import { useNavigation } from './navigationContext';

export function BackButtons() {
  const { canGoBack, canGoForward, back, forward } = useNavigation();
  return (
    <div className="flex shrink-0">
      <IconButton label="Quay lại" icon={<CaretLeftIcon size={18} />} disabled={!canGoBack} onClick={back} />
      <IconButton label="Tiến tới" icon={<CaretRightIcon size={18} />} disabled={!canGoForward} onClick={forward} />
    </div>
  );
}
