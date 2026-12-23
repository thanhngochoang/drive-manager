import { WarningCircleIcon } from '@phosphor-icons/react';
import { errorText } from '@/lib/errors';
import { Button } from '@/ui/Button';

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { title, help } = errorText(error);
  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
      <WarningCircleIcon size={40} className="text-destructive-text" aria-hidden="true" />
      <p className="mt-1 text-base font-semibold">{title}</p>
      <p className="max-w-100 text-muted-foreground">{help}</p>
      <Button className="mt-3" onClick={onRetry}>Thử lại</Button>
    </div>
  );
}
