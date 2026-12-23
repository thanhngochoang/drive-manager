const UNITS = ['byte', 'KB', 'MB', 'GB', 'TB'] as const;
const integer = new Intl.NumberFormat('vi-VN');
const oneDecimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const MB = 1024 ** 2;
export const GB = 1024 ** 3;

/** 1 GB = 1024³ byte, giống cách Google Drive tính hạn mức. */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (unit < UNITS.length - 1 && value >= 1024) {
    value /= 1024;
    unit += 1;
  }
  const text = value >= 100 ? integer.format(Math.round(value)) : oneDecimal.format(value);
  return `${text} ${UNITS[unit]}`;
}

export function formatCount(value: number): string {
  return integer.format(value);
}

export function formatDate(iso: string | null): string {
  const parsed = iso === null ? Number.NaN : Date.parse(iso);
  return Number.isNaN(parsed) ? 'Không rõ' : date.format(parsed);
}

export function formatDateTime(iso: string | null): string {
  const at = iso === null ? Number.NaN : Date.parse(iso);
  return Number.isNaN(at) ? 'Không rõ' : `${clock.format(at)} ${date.format(at)}`;
}

/** 3725000 → "1:02:05" */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  const two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours > 0 ? `${String(hours)}:${two(minutes)}:${two(seconds % 60)}` : `${String(minutes)}:${two(seconds % 60)}`;
}

export function formatBitrate(bytes: number, ms: number): string {
  return `${oneDecimal.format((bytes * 8) / ms / 1000)} Mbps`;
}

/** Trong hôm nay chỉ cần giờ; khác ngày thì kèm ngày để không hiểu nhầm. */
export function formatMoment(at: number, now: number): string {
  const time = clock.format(at);
  return date.format(at) === date.format(now) ? time : `${time} ${date.format(at)}`;
}

export function formatPercent(ratio: number): string {
  const percent = ratio * 100;
  return percent > 0 && percent < 1 ? '<1%' : `${integer.format(Math.round(percent))}%`;
}
