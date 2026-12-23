const GOOGLE: Record<string, string> = {
  folder: 'Folder', document: 'Google Docs', spreadsheet: 'Google Sheets', presentation: 'Google Slides',
  form: 'Google Forms', drawing: 'Google Drawings', shortcut: 'Lối tắt',
};
const GOOGLE_PREFIX = 'application/vnd.google-apps.';
const KINDS = [
  [/^video\//, 'Video'], [/^image\/|photoshop/, 'Ảnh'], [/^audio\//, 'Âm thanh'],
  [/zip|rar|7z|tar|compressed/, 'File nén'], [/^text\/|pdf|word|excel|powerpoint|officedocument|opendocument/, 'Tài liệu'],
] as const;

/** Tên loại file dễ hiểu, kèm đuôi file nếu có: "Video MP4". */
export function fileTypeName({ name, mimeType }: { name: string; mimeType: string }): string {
  if (mimeType.startsWith(GOOGLE_PREFIX)) return GOOGLE[mimeType.slice(GOOGLE_PREFIX.length)] ?? 'File Google';
  const kind = KINDS.find(([pattern]) => pattern.test(mimeType))?.[1] ?? 'File';
  const extension = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1];
  return extension === undefined ? kind : `${kind} ${extension.toUpperCase()}`;
}
