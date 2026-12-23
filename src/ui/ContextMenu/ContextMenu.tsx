import { ContextMenu as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { MENU, MENU_ITEM, MENU_LABEL, MENU_SEPARATOR } from '../Menu/styles';

interface ContextMenuProps {
  /** Các ContextMenuItem */
  menu: ReactNode;
  /** Một phần tử DOM duy nhất, nhận chuột phải */
  children: ReactNode;
}

export function ContextMenu({ menu, children }: ContextMenuProps) {
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{children}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content collisionPadding={8} className={MENU}>{menu}</Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

interface ContextMenuItemProps {
  icon: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  children: ReactNode;
}

export function ContextMenuItem({ icon, onSelect, destructive = false, children }: ContextMenuItemProps) {
  return (
    <Radix.Item className={cn(MENU_ITEM, destructive && 'text-destructive-text')} onSelect={onSelect}>
      {icon}{children}
    </Radix.Item>
  );
}

export function ContextMenuLabel({ children }: { children: ReactNode }) {
  return <Radix.Label className={MENU_LABEL}>{children}</Radix.Label>;
}

export function ContextMenuSeparator() {
  return <Radix.Separator className={MENU_SEPARATOR} />;
}
