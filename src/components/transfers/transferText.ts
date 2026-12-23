import { errorText } from '@/lib/errors';
import { formatBytes, formatCount } from '@/lib/format';
import type { Transfer } from '@/types/drive';

export const isActive = ({ state }: Transfer) => state === 'waiting' || state === 'running';

export function progressText(transfer: Transfer): string {
  const { state, direction, bytes, totalBytes, doneFiles, totalFiles, isFolder, error, failed } = transfer;
  const files = isFolder && totalFiles > 0 ? `${formatCount(doneFiles)}/${formatCount(totalFiles)} file` : '';
  const join = (...parts: string[]) => parts.filter(Boolean).join(', ');
  switch (state) {
    case 'waiting': return 'Đang chờ';
    case 'running':
      if (totalFiles === 0) return 'Đang chuẩn bị…';
      return join(totalBytes > 0 ? `${formatBytes(bytes)} / ${formatBytes(totalBytes)}` : formatBytes(bytes), files);
    case 'done': return join(direction === 'download' ? 'Đã tải xuống' : 'Đã tải lên', files || formatBytes(bytes), mergedText(transfer));
    case 'cancelled': return join('Đã huỷ', files);
    case 'failed': {
      const reason = error === null ? 'Có lỗi' : errorText(error).title;
      return failed.length > 0 && isFolder ? `${formatCount(failed.length)} file lỗi, đã xong ${files}` : reason;
    }
  }
}

function mergedText({ unchanged, replaced, outdated }: Transfer): string {
  return [
    unchanged > 0 && `${formatCount(unchanged)} file đã có sẵn`,
    replaced > 0 && `${formatCount(replaced)} file thay bản cũ`,
    outdated.length > 0 && `${formatCount(outdated.length)} file không tải vì cũ hơn`,
  ].filter(Boolean).join(', ');
}

/** Câu ngắn cho trình đọc màn hình, không kèm phần trăm để khỏi đọc liên tục. */
export function summaryText(list: Transfer[]): string {
  const active = list.filter(isActive).length;
  const failed = list.filter(({ state }) => state === 'failed').length;
  const problem = failed > 0 ? `${formatCount(failed)} mục lỗi` : '';
  if (active > 0) return [`Đang tải ${formatCount(active)} mục`, problem].filter(Boolean).join(', ');
  const done = list.filter(({ state }) => state === 'done').length;
  if (done > 0) return [`Đã tải xong ${formatCount(done)} mục`, problem].filter(Boolean).join(', ');
  return problem || 'Đã huỷ tải';
}
