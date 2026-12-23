import { ArrowRightIcon, type Icon } from '@phosphor-icons/react';
import { formatBytes } from '@/lib/format';

interface CleanupCardProps {
  icon: Icon;
  title: string;
  size: number;
  detail: string;
  onOpen: () => void;
}

export function CleanupCard({ icon: Glyph, title, size, detail, onOpen }: CleanupCardProps) {
  return (
    <button
      type="button" onClick={onOpen}
      className="group flex flex-col items-start gap-1 rounded-card border border-border bg-card p-5 text-left transition-colors duration-150 hover:border-primary"
    >
      <span className="flex w-full items-center gap-2 font-medium">
        <Glyph size={18} className="text-primary" aria-hidden="true" />
        <span className="flex-1">{title}</span>
        <ArrowRightIcon size={16} className="text-muted-foreground group-hover:text-primary" aria-hidden="true" />
      </span>
      <span className="mt-2 text-xl font-semibold tabular-nums">{formatBytes(size)}</span>
      <span className="text-muted-foreground">{detail}</span>
    </button>
  );
}
