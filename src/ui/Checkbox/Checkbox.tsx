import { CheckIcon, MinusIcon } from '@phosphor-icons/react';
import { Checkbox as Radix } from 'radix-ui';
import { cn } from '@/lib/cn';

interface CheckboxProps {
  checked: boolean | 'indeterminate';
  onCheckedChange: (checked: boolean) => void;
  /** Bắt buộc khi không có <label> đi kèm */
  label?: string;
  id?: string;
  disabled?: boolean;
}

export function Checkbox({ checked, onCheckedChange, label, id, disabled }: CheckboxProps) {
  return (
    <Radix.Root
      id={id}
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onCheckedChange={(next) => { onCheckedChange(next === true); }}
      className={cn(
        'relative flex size-4.5 shrink-0 items-center justify-center rounded border border-border-control bg-card',
        // Vùng bấm rộng hơn hình vẽ
        "after:absolute after:-inset-2 after:content-['']",
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        'data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary',
        'disabled:cursor-not-allowed disabled:opacity-40',
      )}
    >
      <Radix.Indicator className="text-on-primary">
        {checked === 'indeterminate'
          ? <MinusIcon size={13} weight="bold" aria-hidden="true" />
          : <CheckIcon size={13} weight="bold" aria-hidden="true" />}
      </Radix.Indicator>
    </Radix.Root>
  );
}
