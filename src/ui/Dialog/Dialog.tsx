import { XIcon } from '@phosphor-icons/react';
import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { IconButton } from '../IconButton';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
}

const SIZES = { md: 'max-w-130', lg: 'max-w-240' } as const;

export function Dialog({ open, onOpenChange, title, description, children, footer, size = 'md' }: DialogProps) {
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className="animate-fade fixed inset-0 z-30 bg-scrim" />
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-6">
          <Radix.Content
            {...(description === undefined ? { 'aria-describedby': undefined } : {})}
            // Không để nút Đóng nhận focus: tooltip của nó hiện lên và chiếm mất phím Esc đầu tiên.
            // Ô cần gõ ngay thì gắn data-autofocus
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              const content = event.currentTarget as HTMLElement;
              (content.querySelector<HTMLElement>('[data-autofocus]') ?? content).focus();
            }}
            className={cn(
              'animate-rise pointer-events-auto flex max-h-full w-full flex-col rounded-card border border-border bg-card shadow-overlay outline-none',
              SIZES[size],
            )}
          >
            <header className="flex items-start gap-4 px-6 pt-5">
              <div className="min-w-0 flex-1">
                <Radix.Title className="text-xl font-semibold wrap-anywhere">{title}</Radix.Title>
                {description !== undefined && (
                  <Radix.Description asChild>
                    <div className="mt-1 text-muted-foreground">{description}</div>
                  </Radix.Description>
                )}
              </div>
              <Radix.Close asChild>
                <IconButton label="Đóng" icon={<XIcon size={18} />} />
              </Radix.Close>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
            {footer !== undefined && (
              <footer className="flex justify-end gap-2 border-t border-border px-6 py-4">{footer}</footer>
            )}
          </Radix.Content>
        </div>
      </Radix.Portal>
    </Radix.Root>
  );
}
