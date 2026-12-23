import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { go, push, START, type History } from './history';
import { NavigationContext, type Route } from './navigationContext';
import { PageMemoryContext, type PageMemory } from './pageMemory';
import { SwipeIndicator } from './SwipeIndicator';
import { useBackShortcuts } from './useBackShortcuts';

interface Visits {
  history: History;
  memories: ReadonlyMap<number, PageMemory>;
}

/** Mỗi lần xem trang có một vùng nhớ riêng; trang bị bỏ khỏi lịch sử thì vùng nhớ mất theo. */
function visit({ memories }: Visits, history: History): Visits {
  return { history, memories: new Map(history.entries.map(({ id }) => [id, memories.get(id) ?? new Map<string, unknown>()])) };
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [{ history, memories }, setVisits] = useState(() => visit({ history: START, memories: new Map() }, START));
  const navigate = useCallback((route: Route) => {
    setVisits((current) => visit(current, push(current.history, route)));
  }, []);
  const step = useCallback((delta: -1 | 1) => {
    setVisits((current) => visit(current, go(current.history, delta)));
  }, []);
  useBackShortcuts(step);

  const { id, route } = history.entries[history.index] ?? { id: 0, route: { page: 'overview' } };
  const value = useMemo(() => ({
    route,
    visitId: id,
    navigate,
    canGoBack: history.index > 0,
    canGoForward: history.index < history.entries.length - 1,
    back: () => { step(-1); },
    forward: () => { step(1); },
  }), [history, id, route, navigate, step]);
  return (
    <NavigationContext value={value}>
      <PageMemoryContext value={memories.get(id) ?? null}>{children}</PageMemoryContext>
      <SwipeIndicator />
    </NavigationContext>
  );
}
