import { GB, MB } from '@/lib/format';

export interface MockNode {
  id: string;
  name: string;
  parent: string;
  mimeType: string;
  size: number;
  md5: string | null;
  modifiedTime: string;
  shared: boolean;
  trashed: boolean;
  canTrash: boolean;
}

export const FOLDER_MIME = 'application/vnd.google-apps.folder';

const MIME: Record<string, string> = {
  mp4: 'video/mp4', mov: 'video/quicktime', jpg: 'image/jpeg', png: 'image/png', mp3: 'audio/mpeg',
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip', rar: 'application/vnd.rar', psd: 'image/vnd.adobe.photoshop',
  gdoc: 'application/vnd.google-apps.document', dmg: 'application/x-apple-diskimage',
};

const day = (offset: number) =>
  new Date(Date.UTC(2026, 11, 20) - offset * 86_400_000).toISOString();

function folder(id: string, name: string, parent = 'root', extra: Partial<MockNode> = {}): MockNode {
  return {
    id, name, parent, mimeType: FOLDER_MIME, size: 0, md5: null, modifiedTime: day(30),
    shared: false, trashed: false, canTrash: true, ...extra,
  };
}

function file(name: string, parent: string, size: number, age: number, extra: Partial<MockNode> = {}): MockNode {
  const id = `${parent}/${name}/${String(age)}`;
  const extension = name.split('.').pop() ?? '';
  return {
    id, name, parent, mimeType: MIME[extension] ?? 'application/octet-stream', size, md5: id,
    modifiedTime: day(age), shared: false, trashed: false, canTrash: true, ...extra,
  };
}

function photos(parent: string, count: number, prefix: string): MockNode[] {
  return Array.from({ length: count }, (_, i) =>
    file(`${prefix}_${String(1000 + i)}.jpg`, parent, (2 + ((i * 37) % 70) / 10) * MB, 60 + i * 3));
}

export function createSeed(): MockNode[] {
  return [
    folder('video', 'Video'),
    folder('wedding', 'Đám cưới', 'video', { shared: true }),
    folder('raw', 'Bản quay gốc chưa cắt dựng', 'wedding'),
    folder('cam-a', 'Máy A', 'raw'),
    folder('travel', 'Du lịch', 'video'),
    folder('trip-1', 'Đà Lạt', 'travel'),
    folder('trip-2', 'Đà Lạt', 'travel', { shared: true }),
    folder('trip-3', 'Đà Lạt', 'travel'),
    folder('backup', 'Sao lưu'),
    folder('old-pc', 'Máy tính cũ', 'backup'),
    folder('work', 'Công việc'),
    folder('project-a', 'Dự án A', 'work'),
    folder('contracts', 'Hợp đồng', 'work', { shared: true }),
    folder('photo', 'Ảnh'),
    folder('photo-2025', '2025', 'photo'),
    folder('photo-2024', '2024', 'photo'),
    folder('empty', 'Thư mục trống'),
    file('video-cuoi.mp4', 'wedding', 2.1 * GB, 1015, { shared: true, md5: 'wedding-video' }),
    file('video-cuoi (1).mp4', 'old-pc', 2.1 * GB, 1200, { md5: 'wedding-video' }),
    file('anh-cuoi.rar', 'wedding', 980 * MB, 915),
    file('canh-quay-01-nha-trai-buoi-sang-truoc-gio-don-dau.mov', 'cam-a', 640 * MB, 1020),
    file('da-lat.mp4', 'travel', 1.2 * GB, 420),
    file('phu-quoc.mov', 'travel', 716 * MB, 260),
    file('ho-xuan-huong.jpg', 'trip-1', 4 * MB, 430),
    file('langbiang.jpg', 'trip-1', 5 * MB, 431),
    file('doi-che.jpg', 'trip-2', 3 * MB, 432),
    file('cho-dem.jpg', 'trip-3', 6 * MB, 433),
    file('backup-2022.zip', 'backup', 1.4 * GB, 1140),
    file('o-dia-d.zip', 'old-pc', 920 * MB, 1300),
    file('thiet-ke-logo.psd', 'project-a', 310 * MB, 88, { md5: 'logo' }),
    file('thiet-ke-logo - Bản sao.psd', 'project-a', 310 * MB, 120, { md5: 'logo' }),
    file('thiet-ke-logo cuối cùng.psd', 'contracts', 310 * MB, 95, { md5: 'logo', shared: true }),
    file('bao-cao-quy-3.pdf', 'work', 18 * MB, 70, { md5: 'report' }),
    file('bao-cao-quy-3.pdf', 'contracts', 18 * MB, 82, { md5: 'report' }),
    file('hop-dong-thue-nha.docx', 'contracts', 2.4 * MB, 410, { canTrash: false }),
    file('Kế hoạch năm 2027.gdoc', 'work', 0.2 * MB, 2, { md5: null }),
    file('podcast-tap-12.mp3', 'root', 74 * MB, 190),
    file('bo-cai-phan-mem.dmg', 'root', 240 * MB, 500),
    file('tai-lieu-nhom.pdf', 'outside', 46 * MB, 33, { shared: true }),
    file('ban-nhap-cu.mp4', 'video', 540 * MB, 640, { trashed: true }),
    file('anh-mo.jpg', 'photo', 6 * MB, 300, { trashed: true }),
    file('cai-dat-cu.zip', 'backup', 310 * MB, 800, { trashed: true }),
    ...photos('photo-2025', 140, 'IMG'),
    ...photos('photo-2024', 90, 'DSC'),
  ];
}
