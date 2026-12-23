import type { Route } from './navigationContext';

export interface HistoryEntry {
  id: number;
  route: Route;
}

export interface History {
  entries: HistoryEntry[];
  index: number;
}

const MAX_ENTRIES = 100;

export const START: History = { entries: [{ id: 0, route: { page: 'overview' } }], index: 0 };

const same = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b);

/** Mở trang mới thì bỏ các trang phía trước, giống trình duyệt. */
export function push({ entries, index }: History, route: Route): History {
  const current = entries[index];
  if (current && same(current.route, route)) return { entries, index };
  const id = Math.max(...entries.map((entry) => entry.id)) + 1;
  const next = [...entries.slice(0, index + 1), { id, route }].slice(-MAX_ENTRIES);
  return { entries: next, index: next.length - 1 };
}

export function go({ entries, index }: History, delta: number): History {
  return { entries, index: Math.min(entries.length - 1, Math.max(0, index + delta)) };
}
