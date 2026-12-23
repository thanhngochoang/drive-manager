import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import { Select as Radix } from 'radix-ui';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
}

export function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  return (
    <Radix.Root value={value} onValueChange={(next) => { onChange(next as T); }}>
      <Radix.Trigger
        aria-label={label}
        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-control border border-border-control bg-card px-3 text-sm whitespace-nowrap hover:bg-hover"
      >
        <Radix.Value />
        <Radix.Icon><CaretDownIcon size={14} aria-hidden="true" /></Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          sideOffset={4}
          className="animate-fade z-50 min-w-(--radix-select-trigger-width) rounded-control border border-border bg-card p-1 shadow-overlay"
        >
          <Radix.Viewport>
            {options.map((option) => (
              <Radix.Item
                key={option.value}
                value={option.value}
                className="flex h-8 cursor-pointer items-center justify-between gap-4 rounded px-2.5 text-sm outline-none data-highlighted:bg-hover"
              >
                <Radix.ItemText>{option.label}</Radix.ItemText>
                <Radix.ItemIndicator>
                  <CheckIcon size={14} className="text-primary" aria-hidden="true" />
                </Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
