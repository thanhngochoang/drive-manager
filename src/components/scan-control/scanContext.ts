import { createContext, use } from 'react';
import type { AppError, ScanProgress } from '@/types/drive';

export interface ScanState {
  running: boolean;
  /** Chưa quét lần nào từ khi mở app */
  idle: boolean;
  progress: ScanProgress | null;
  /** Lỗi hoặc huỷ của lần quét gần nhất */
  error: AppError | null;
  start: () => void;
  /** Bỏ dữ liệu đã lưu và đọc lại toàn bộ */
  startFull: () => void;
  cancel: () => void;
}

export const ScanContext = createContext<ScanState | null>(null);

export function useScan(): ScanState {
  const scan = use(ScanContext);
  if (scan === null) throw new Error('useScan cần nằm trong ScanProvider');
  return scan;
}
