import { formatBytes } from '@/lib/format';

export function FileSize({ bytes }: { bytes: number }) {
  return <span className="whitespace-nowrap tabular-nums">{formatBytes(bytes)}</span>;
}
