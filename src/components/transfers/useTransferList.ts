import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { Transfer } from '@/types/drive';
import { isActive } from './transferText';

/** Danh sách đang tải do Rust đẩy sang; tải lên xong thì làm mới dữ liệu Drive. */
export function useTransferList(): Transfer[] {
  const service = useDriveService();
  const client = useQueryClient();
  const [list, setList] = useState<Transfer[]>([]);
  useEffect(() => {
    let uploading = new Set<number>();
    return service.watchTransfers((transfers) => {
      const active = new Set(transfers.filter((item) => item.direction === 'upload' && isActive(item)).map((item) => item.id));
      const settled = [...uploading].some((id) => !active.has(id));
      uploading = active;
      setList(transfers);
      if (settled) void client.invalidateQueries({ queryKey: queryKeys.drive });
    });
  }, [service, client]);
  return list;
}
