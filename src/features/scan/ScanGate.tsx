import { useEffect, type ReactNode } from 'react';
import { ErrorState } from '@/components/feedback';
import { useOverview } from '@/components/layout';
import { useScan } from '@/components/scan-control';
import { Spinner } from '@/ui/Spinner';
import { ScanPage } from './ScanPage';

export function ScanGate({ children }: { children: ReactNode }) {
  const { data: overview, error, refetch } = useOverview();
  const { idle, start } = useScan();

  // Có dữ liệu lưu từ lần trước: vào app ngay, rồi hỏi Google phần thay đổi ở phía sau
  const restored = overview != null && idle;
  useEffect(() => { if (restored) start(); }, [restored, start]);

  if (error && !overview) {
    return <div className="flex h-full"><ErrorState error={error} onRetry={() => { void refetch(); }} /></div>;
  }
  if (overview === undefined) {
    return <div role="status" aria-label="Đang tải" className="flex h-full items-center justify-center text-primary"><Spinner size={32} /></div>;
  }
  return overview === null ? <ScanPage /> : children;
}
