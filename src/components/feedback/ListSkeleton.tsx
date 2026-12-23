import { Skeleton } from '@/ui/Skeleton';

export function ListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Đang tải" className="flex flex-col gap-3 p-4">
      {Array.from({ length: rows }, (_, index) => <Skeleton key={index} className="h-10" />)}
    </div>
  );
}
