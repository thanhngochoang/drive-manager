import { createContext, use, useCallback, useState } from 'react';

/** Những gì một lần xem trang cần nhớ (cuộn, bộ lọc) để quay lại đúng chỗ. */
export type PageMemory = Map<string, unknown>;

export const PageMemoryContext = createContext<PageMemory | null>(null);

/** Như useState, nhưng giá trị còn nguyên khi quay lại trang bằng Back hoặc Forward. */
export function useRemembered<Value>(name: string, initial: Value) {
  const memory = use(PageMemoryContext);
  const [value, setValue] = useState(() => (memory?.has(name) === true ? memory.get(name) as Value : initial));
  const update = useCallback((next: Value) => {
    memory?.set(name, next);
    setValue(next);
  }, [memory, name]);
  return [value, update] as const;
}

/** Nhớ vị trí cuộn mà không vẽ lại khi cuộn. */
export function useScrollMemory(name: string) {
  const memory = use(PageMemoryContext);
  const [initialOffset] = useState(() => (memory?.get(name) as number | undefined) ?? 0);
  const onScroll = useCallback((event: { currentTarget: HTMLElement }) => {
    memory?.set(name, event.currentTarget.scrollTop);
  }, [memory, name]);
  return { initialOffset, onScroll };
}
