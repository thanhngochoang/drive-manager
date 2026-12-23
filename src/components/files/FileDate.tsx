import { formatDate } from '@/lib/format';

export function FileDate({ iso }: { iso: string | null }) {
  return (
    <time dateTime={iso ?? undefined} className="whitespace-nowrap text-muted-foreground tabular-nums">
      {formatDate(iso)}
    </time>
  );
}
