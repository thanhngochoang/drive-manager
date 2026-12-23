import { createContext, use } from 'react';
import type { Transfer } from '@/types/drive';

export interface Transfers {
  list: Transfer[];
  download: (ids: string[]) => void;
  /** Mở hộp thoại chọn file hoặc folder trên máy, rồi hỏi nơi lưu trên Drive */
  upload: (kind: 'files' | 'folders', folderId?: string) => void;
}

export const TransfersContext = createContext<Transfers | null>(null);

export function useTransfers(): Transfers {
  const transfers = use(TransfersContext);
  if (transfers === null) throw new Error('useTransfers cần nằm trong TransfersProvider');
  return transfers;
}
