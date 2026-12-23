import { TrashIcon } from '@phosphor-icons/react';
import { Button, type ButtonProps } from '@/ui/Button';

export function TrashButton(props: Omit<ButtonProps, 'variant' | 'icon' | 'children'>) {
  return (
    <Button variant="destructive" icon={<TrashIcon size={16} aria-hidden="true" />} {...props}>
      Vào thùng rác
    </Button>
  );
}
