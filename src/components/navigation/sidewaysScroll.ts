const RECENT = 1000;

/**
 * Theo dõi việc cuộn ngang nội dung (như sơ đồ thư mục), để thao tác vuốt đó không bị hiểu là lùi trang.
 * Đã ở mép thì nội dung không cuộn nữa, nên vuốt tiếp sẽ lùi trang như trình duyệt.
 */
export function watchSidewaysScroll() {
  const offsets = new WeakMap<Element, number>();
  let last = Number.NEGATIVE_INFINITY;
  const onScroll = ({ target }: Event) => {
    if (!(target instanceof Element)) return;
    // Độ nảy ở mép của macOS vượt ra ngoài khoảng này và không tính là cuộn
    const left = Math.min(Math.max(0, target.scrollLeft), Math.max(0, target.scrollWidth - target.clientWidth));
    if (left !== (offsets.get(target) ?? 0)) last = performance.now();
    offsets.set(target, left);
  };
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return {
    isRecent: () => performance.now() - last < RECENT,
    stop: () => { window.removeEventListener('scroll', onScroll, { capture: true }); },
  };
}
