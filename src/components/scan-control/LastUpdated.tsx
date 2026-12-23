import { useEffect, useState } from 'react';
import { formatMoment } from '@/lib/format';
import { useOverview } from './useOverview';

const MINUTE = 60_000;

/** Giờ của lần gần nhất đọc dữ liệu từ Drive thành công. */
export function LastUpdated() {
  const updatedAt = useOverview().data?.updatedAt ?? null;
  // Qua nửa đêm thì phải hiện thêm ngày, kể cả khi không có gì khác thay đổi
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()); }, MINUTE);
    return () => { clearInterval(timer); };
  }, []);
  if (updatedAt === null) return null;
  return <p className="text-xs text-muted-foreground tabular-nums">Cập nhật lúc {formatMoment(updatedAt, Math.max(now, updatedAt))}</p>;
}
