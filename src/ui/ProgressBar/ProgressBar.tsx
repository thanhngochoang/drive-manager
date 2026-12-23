import { cn } from '@/lib/cn';

export interface ProgressSegment {
  value: number;
  className: string;
}

interface ProgressBarProps {
  label: string;
  max: number;
  segments: ProgressSegment[];
  size?: 'sm' | 'lg';
}

export function ProgressBar({ label, max, segments, size = 'sm' }: ProgressBarProps) {
  const safeMax = Math.max(max, 1);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const percent = Math.min(100, Math.round((total / safeMax) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('flex w-full gap-0.5 overflow-hidden rounded-full bg-border', size === 'sm' ? 'h-1.5' : 'h-3')}
    >
      {segments.filter((segment) => segment.value > 0).map((segment) => (
        <div
          key={segment.className}
          className={cn('h-full min-w-0.5', segment.className)}
          style={{ width: `${String(Math.min(100, (segment.value / safeMax) * 100))}%` }}
        />
      ))}
    </div>
  );
}
