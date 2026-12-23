import type { ItemDetails, Preview } from '@/types/drive';
import type { MockNode } from './seed';

/** Ảnh vẽ sẵn thay cho ảnh thật của Google. */
export function mockPreview({ name, mimeType }: MockNode): Preview {
  if (/zip|rar|diskimage|audio/.test(mimeType)) return { kind: 'unavailable' };
  if (/document/.test(mimeType)) {
    return { kind: 'text', text: `${name}\n\n${'Nội dung mẫu của tài liệu.\n'.repeat(40)}`, truncated: true };
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2563eb"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs>
    <rect width="1600" height="1000" fill="url(#g)"/><circle cx="1200" cy="300" r="140" fill="#fde68a"/>
    <path d="M0 1000 500 450 850 800 1100 600 1600 1000z" fill="#0f172a" opacity=".6"/></svg>`;
  const dataUrl = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return mimeType.startsWith('video/') ? { kind: 'video' } : { kind: 'image', dataUrl, lowRes: false };
}

export function mockDetails({ mimeType, md5, modifiedTime }: MockNode): ItemDetails {
  const video = mimeType.startsWith('video/');
  const visual = video || mimeType.startsWith('image/');
  return {
    createdTime: modifiedTime, lastEditor: 'Người dùng thử', description: null, md5,
    width: visual ? 1920 : null, height: visual ? 1080 : null, durationMs: video ? 3_725_000 : null,
  };
}
