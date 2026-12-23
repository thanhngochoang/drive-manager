import { CheckIcon } from '@phosphor-icons/react';
import { DropdownMenu as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import type { SelectOption } from '../Select';
import { MENU, MENU_ITEM, MENU_LABEL, MENU_SEPARATOR } from './styles';

export function Menu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className={MENU}
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

interface MenuItemProps {
  icon?: ReactNode;
  onSelect: () => void;
  children: ReactNode;
}

export function MenuItem({ icon, onSelect, children }: MenuItemProps) {
  return <Radix.Item className={MENU_ITEM} onSelect={onSelect}>{icon}{children}</Radix.Item>;
}

interface MenuRadioGroupProps<T extends string> {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
}

export function MenuRadioGroup<T extends string>({ label, value, options, onChange }: MenuRadioGroupProps<T>) {
  return (
    <>
      <Radix.Label className={MENU_LABEL}>{label}</Radix.Label>
      <Radix.RadioGroup value={value} onValueChange={(next) => { onChange(next as T); }}>
        {options.map((option) => (
          <Radix.RadioItem key={option.value} value={option.value} className={`${MENU_ITEM} justify-between`}>
            {option.label}
            <Radix.ItemIndicator>
              <CheckIcon size={14} className="text-primary" aria-hidden="true" />
            </Radix.ItemIndicator>
          </Radix.RadioItem>
        ))}
      </Radix.RadioGroup>
    </>
  );
}

export function MenuSeparator() {
  return <Radix.Separator className={MENU_SEPARATOR} />;
}
