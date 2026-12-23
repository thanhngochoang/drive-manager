/** Ảnh giả: mỗi mục một màu, để nhìn ra lưới khi chạy bằng dữ liệu mẫu. */
export function mockThumbnail(mimeType: string, id: string): string | null {
  if (!/^(image|video)\//.test(mimeType)) return null;
  const hue = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="hsl(${String(hue)} 45% 65%)"/><path d="M0 3l1.4-1.6L2.4 2.4l.6-.6L4 3z" fill="hsl(${String(hue)} 45% 40%)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
