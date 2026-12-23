import { ArrowClockwiseIcon, VideoCameraSlashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/feedback';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import { Button } from '@/ui/Button';

interface VideoPreviewProps {
  id: string;
  name: string;
}

/** Trình phát có sẵn của trình duyệt; định dạng nào máy không hỗ trợ thì mời tải về. */
export function VideoPreview({ id, name }: VideoPreviewProps) {
  const service = useDriveService();
  const url = service.videoUrl(id);
  // Tải song song, không bắt trình phát phải chờ
  const { data: poster } = useQuery({
    queryKey: queryKeys.videoPoster(id), queryFn: () => service.getVideoPoster(id), staleTime: Infinity, retry: false,
  });
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (video === null) return;
    video.src = url;
    // Gỡ nguồn khi đóng, nếu không trình duyệt vẫn tải tiếp ở phía sau
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [url, failed]);

  if (failed) {
    return (
      <EmptyState
        icon={<VideoCameraSlashIcon size={40} />} title="Không phát được video này"
        description="Máy có thể không hỗ trợ định dạng này, hoặc mạng bị ngắt. Bạn có thể thử lại, tải xuống hoặc mở trên Drive."
        action={(
          <Button icon={<ArrowClockwiseIcon size={16} aria-hidden="true" />} onClick={() => { setFailed(false); }}>Thử lại</Button>
        )}
      />
    );
  }
  return (
    <video
      ref={videoRef} controls playsInline preload="auto" poster={poster ?? undefined}
      aria-label={`Video ${name}`} onError={() => { setFailed(true); }}
      className="min-h-0 w-full flex-1 rounded-control bg-scrim object-contain"
    />
  );
}
