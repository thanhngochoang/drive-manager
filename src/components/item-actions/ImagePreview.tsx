import { CornersInIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/cn';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import { IconButton } from '@/ui/IconButton';
import { useImageZoom } from './useImageZoom';

interface ImagePreviewProps {
  id: string;
  name: string;
  dataUrl: string;
  lowRes: boolean;
}

const KEEP = 5 * 60 * 1000;

/** Ảnh vừa khung, phóng to được bằng nút, chụm hai ngón, bấm đúp hoặc phím + và -. */
export function ImagePreview({ id, name, dataUrl, lowRes }: ImagePreviewProps) {
  const service = useDriveService();
  const { viewportRef, scale, dragging, zoomIn, zoomOut, fit, canZoomIn, canZoomOut, handlers } = useImageZoom();
  const zoomed = scale > 1;
  // Bản nét hơn chỉ cần khi phóng to; không có thì vẫn dùng ảnh đang hiện
  const { data: large } = useQuery({
    queryKey: queryKeys.largeImage(id), queryFn: () => service.getLargeImage(id),
    enabled: zoomed && !lowRes, staleTime: KEEP, gcTime: KEEP, retry: false,
  });
  const size = `${String(scale * 100)}%`;
  return (
    <>
      <div className="relative min-h-0 flex-1">
        <div
          ref={viewportRef} role="group" aria-label="Vùng xem ảnh" tabIndex={0} {...handlers}
          className={cn('size-full overflow-auto overscroll-contain rounded-control', zoomed && (dragging ? 'cursor-grabbing' : 'cursor-grab'))}
        >
          <div style={{ width: size, height: size }}>
            <img src={large ?? dataUrl} alt={`Xem trước ${name}`} draggable={false} className="size-full object-contain select-none" />
          </div>
        </div>
        <div role="toolbar" aria-label="Phóng to ảnh" className="absolute right-4 bottom-4 flex items-center gap-1 rounded-control border border-border bg-card p-1">
          <IconButton label="Thu nhỏ" icon={<MagnifyingGlassMinusIcon size={18} />} disabled={!canZoomOut} onClick={zoomOut} />
          <span aria-live="polite" className="w-12 text-center text-xs tabular-nums">{Math.round(scale * 100)}%</span>
          <IconButton label="Phóng to" icon={<MagnifyingGlassPlusIcon size={18} />} disabled={!canZoomIn} onClick={zoomIn} />
          <IconButton label="Vừa khung" icon={<CornersInIcon size={18} />} disabled={!canZoomOut} onClick={fit} />
        </div>
      </div>
      {lowRes && <p className="pt-2 text-center text-muted-foreground">Chỉ có ảnh thu nhỏ lưu sẵn trong file này.</p>}
    </>
  );
}
