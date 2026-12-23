import type { ReactNode } from 'react';
import { BackButtons } from '@/components/navigation';
import { RescanButton } from '@/components/scan-control';

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="flex shrink-0 items-start gap-4">
      <BackButtons />
      <div className="min-w-0 flex-1">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-0.5 min-h-5 text-muted-foreground tabular-nums">{description}</p>
      </div>
      {actions}
      <RescanButton />
    </header>
  );
}
