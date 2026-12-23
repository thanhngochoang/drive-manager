import { describe, expect, it } from 'vitest';
import { formatBitrate, formatBytes, formatDate, formatDuration, formatMoment, formatPercent, GB, MB } from './format';

describe('format', () => {
  it.each([
    [0, '0 byte'], [1023, '1.023 byte'], [1024, '1 KB'], [2.1 * GB, '2,1 GB'], [640 * MB, '640 MB'],
  ])('đổi %d byte thành %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });

  it('không hiện ngày sai khi thiếu dữ liệu', () => {
    expect(formatDate(null)).toBe('Không rõ');
    expect(formatDate('abc')).toBe('Không rõ');
    expect(formatDate('2023-03-12T10:00:00Z')).toBe('12/03/2023');
  });

  it('giờ trong ngày thì gọn, khác ngày thì kèm ngày', () => {
    const at = new Date(2026, 11, 23, 9, 5).getTime();
    expect(formatMoment(at, new Date(2026, 11, 23, 21, 0).getTime())).toBe('09:05');
    expect(formatMoment(at, new Date(2026, 11, 24, 0, 1).getTime())).toBe('09:05 23/12/2026');
  });

  it('đổi độ dài và tốc độ bit của video', () => {
    expect([formatDuration(3_725_000), formatDuration(65_400), formatDuration(900)]).toEqual(['1:02:05', '1:05', '0:01']);
    expect(formatBitrate(15_000_000, 10_000)).toBe('12 Mbps');
  });

  it('không làm tròn phần rất nhỏ thành 0%', () => {
    expect(formatPercent(0.001)).toBe('<1%');
    expect(formatPercent(0)).toBe('0%');
  });
});
