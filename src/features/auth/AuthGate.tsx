import type { ReactNode } from 'react';
import { ErrorState } from '@/components/feedback';
import type { Account } from '@/types/drive';
import { Spinner } from '@/ui/Spinner';
import { useSession } from './hooks/useSession';
import { NotConfiguredPage } from './NotConfiguredPage';
import { SignInPage } from './SignInPage';

export function AuthGate({ children }: { children: (account: Account) => ReactNode }) {
  const { data: session, error, refetch } = useSession();
  if (error) return <div className="flex h-full"><ErrorState error={error} onRetry={() => { void refetch(); }} /></div>;
  if (!session) {
    return (
      <div role="status" aria-label="Đang mở ứng dụng" className="flex h-full items-center justify-center text-primary">
        <Spinner size={32} />
      </div>
    );
  }
  if (!session.configured) return <NotConfiguredPage />;
  if (session.account === null) return <SignInPage />;
  return children(session.account);
}
