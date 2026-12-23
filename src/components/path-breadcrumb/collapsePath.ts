import type { PathSegment } from '@/types/drive';

interface CollapsedPath {
  first: PathSegment | null;
  hidden: PathSegment[];
  tail: PathSegment[];
}

/** Giữ đoạn đầu và các đoạn cuối; phần giữa gộp lại khi dài hơn maxVisible. */
export function collapsePath(segments: PathSegment[], maxVisible: number): CollapsedPath {
  const [first = null, ...rest] = segments;
  const overflow = segments.length - maxVisible;
  if (overflow <= 0) return { first, hidden: [], tail: rest };
  return { first, hidden: rest.slice(0, overflow), tail: rest.slice(overflow) };
}
