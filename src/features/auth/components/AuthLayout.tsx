import type { ReactNode } from 'react';
import { BrandMark } from '@/components/layout';
import { Card } from '@/ui/Card';

interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  return (
    <main className="flex h-full items-center justify-center overflow-y-auto p-6">
      <Card className="flex w-full max-w-130 flex-col gap-6 p-8">
        <header className="flex flex-col items-center gap-2 text-center">
          <BrandMark size={48} />
          <h1 className="mt-2 text-3xl font-semibold text-balance">{title}</h1>
          <p className="max-w-100 text-balance text-muted-foreground">{description}</p>
        </header>
        {children}
      </Card>
    </main>
  );
}
