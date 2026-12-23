import { useEffect } from 'react';
import { BrandMark } from '@/components/layout';
import { useScan } from '@/components/scan-control';
import { errorText } from '@/lib/errors';
import { formatBytes, formatCount } from '@/lib/format';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Spinner } from '@/ui/Spinner';

/** Lần quét đầu sau khi mở app hoặc đăng nhập. */
export function ScanPage() {
  const { running, progress, error, start, cancel } = useScan();

  useEffect(() => {
    if (!running && error === null) start();
  }, [running, error, start]);

  return (
    <main className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <BrandMark size={48} />
      {error !== null && !running ? (
        <>
          <Alert tone={error.code === 'ScanCancelled' ? 'info' : 'error'} title={errorText(error).title}>
            {errorText(error).help}
          </Alert>
          <Button variant="primary" onClick={start}>Quét Drive</Button>
        </>
      ) : (
        <>
          <h1 className="text-xl font-semibold">Đang đọc danh sách file</h1>
          <p className="flex items-center gap-2 text-muted-foreground tabular-nums">
            <Spinner />
            {formatCount(progress?.items ?? 0)} mục, {formatBytes(progress?.bytes ?? 0)}
          </p>
          <p className="max-w-100 text-muted-foreground">
            Drive nhiều file có thể mất vài phút. Quét chỉ đọc thông tin, không thay đổi gì.
          </p>
          <Button onClick={cancel}>Huỷ</Button>
        </>
      )}
    </main>
  );
}
