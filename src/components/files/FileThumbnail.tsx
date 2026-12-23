import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem } from '@/types/drive';
import { FileIcon } from './FileIcon';

const KEEP = 10 * 60 * 1000;
/** Cuộn nhanh qua thì ô biến mất trước khi hết thời gian này, nên không phải tải ảnh */
const SETTLE = 120;

/** Ảnh thu nhỏ của Google; trong lúc chờ, hoặc khi không có, hiện biểu tượng loại file. */
export function FileThumbnail({ item }: { item: DriveItem }) {
  const service = useDriveService();
  const { data } = useQuery({
    queryKey: queryKeys.thumbnail(item.id, item.modifiedTime),
    queryFn: async ({ signal }) => {
      await new Promise((resolve) => { setTimeout(resolve, SETTLE); });
      signal.throwIfAborted();
      return service.getThumbnail(item.id);
    },
    enabled: !item.isFolder, gcTime: KEEP,
  });
  if (typeof data === 'string') return <img src={data} alt="" draggable={false} className="size-full object-cover" />;
  return <FileIcon item={item} size={48} />;
}
