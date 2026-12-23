import type { ReactNode } from 'react';
import { JobPanel } from '@/components/jobs';
import { TransferPanel } from '@/components/transfers';
import type { Account } from '@/types/drive';
import { Sidebar } from './Sidebar';

export function AppShell({ account, children }: { account: Account; children: ReactNode }) {
  return (
    <div className="flex h-full">
      <Sidebar account={account} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-6">{children}</main>
        <JobPanel />
        <TransferPanel />
      </div>
    </div>
  );
}
