// Hợp đồng dữ liệu giữa giao diện và Rust (src-tauri/src/dto.rs). Sửa bên này thì sửa cả bên kia.

export interface PathSegment {
  /** "root" = Drive của tôi, "outside" = Ngoài folder của bạn, còn lại là id folder */
  id: string;
  name: string;
}

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  /** Byte tính vào hạn mức; với folder là tổng gồm folder con */
  size: number;
  /** ISO 8601 */
  modifiedTime: string | null;
  /** Các folder chứa mục này, từ gốc đến folder cha */
  path: PathSegment[];
  shared: boolean;
  canTrash: boolean;
  canMove: boolean;
  /** Có vẻ thuộc mục "Máy tính" trên Drive, tức folder đồng bộ từ một máy */
  synced: boolean;
  /** Số file bên trong (đệ quy); 0 với file */
  fileCount: number;
}

/** Phần không có trong kết quả quét; null là Drive không có */
export interface ItemDetails {
  createdTime: string | null;
  lastEditor: string | null;
  description: string | null;
  md5: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  totalSize: number;
}

export interface Account {
  name: string;
  email: string;
}

export interface Session {
  /** false khi bản build thiếu Google OAuth client */
  configured: boolean;
  account: Account | null;
}

export interface SignOutResult {
  /** false khi đã xoá trên máy nhưng chưa thu hồi được với Google */
  revoked: boolean;
}

export interface Quota {
  /** null = tài khoản không giới hạn */
  limit: number | null;
  usage: number;
  driveUsage: number;
  trashUsage: number;
  /** Gmail và Photos gộp chung */
  otherUsage: number;
}

export interface Overview {
  quota: Quota;
  /** Lần gần nhất đọc từ Drive (mili giây Unix) */
  updatedAt: number | null;
  fileCount: number;
  folderCount: number;
  filesSize: number;
  duplicateGroups: number;
  duplicateReclaimable: number;
  trashCount: number;
  /** File từ 100 MB */
  largeFileCount: number;
  largeFileSize: number;
}

export interface ScanProgress {
  items: number;
  bytes: number;
}

/** Đếm theo mục: một folder chuyển nguyên khối là một mục */
export interface BatchProgress {
  done: number;
  failed: number;
  total: number;
}

export type FileCategory =
  | 'all' | 'video' | 'image' | 'audio' | 'document' | 'archive' | 'other';
export type SortKey = 'size' | 'name' | 'modifiedTime';

export interface ItemSort {
  key: SortKey;
  descending: boolean;
}

export interface FileQuery {
  search: string;
  category: FileCategory;
  minSize: number;
  sortBy: SortKey;
  descending: boolean;
  offset: number;
  limit: number;
}

export interface FolderView {
  folder: DriveItem;
  /** Folder con và file trực tiếp, nặng nhất trước */
  children: Page<DriveItem>;
}

export interface DuplicateGroup {
  key: string;
  /** Dung lượng lớn nhất của một bản */
  size: number;
  /** Phần tử đầu là bản nên giữ: tên ngắn nhất, bằng nhau thì mới nhất */
  files: DriveItem[];
}

export interface DuplicatePage {
  groups: DuplicateGroup[];
  totalGroups: number;
  reclaimable: number;
}

export interface TrashPreview {
  /** Đã bỏ các mục nằm trong folder cũng được chọn */
  items: DriveItem[];
  totalSize: number;
  sharedCount: number;
  folderCount: number;
}

/** Một id: gộp với các folder cùng tên bên cạnh. Nhiều id: gộp đúng các folder đó. */
export interface MergeTarget {
  folderIds: string[];
  /** Không có thì giữ folder nhiều mục nhất */
  keepId?: string;
}

export interface MergePreview {
  /** Mỗi nhóm là các folder cùng tên trong một folder: folder được giữ, và tổng số folder. Chỉ gồm các nhóm đầu. */
  groups: { folder: DriveItem; count: number }[];
  groupCount: number;
  removedCount: number;
  moveCount: number;
  /** File trùng tên và giống hệt nội dung, sẽ vào thùng rác */
  copyCount: number;
  sharedCount: number;
}

export interface DuplicateSelection {
  keepId: string;
  trashIds: string[];
}

export type ErrorCode =
  | 'NotConfigured' | 'SignInCancelled' | 'SignInTimeout' | 'AuthExpired' | 'Offline'
  | 'RateLimited' | 'PermissionDenied' | 'NotFound' | 'ScanCancelled' | 'NotScanned'
  | 'KeepFileChanged' | 'InvalidSelection' | 'InvalidMove' | 'MoveBlocked' | 'FolderNotEmpty' | 'NestedFolders' | 'NameTaken' | 'OlderThanDrive' | 'BadRequest' | 'PreviewCancelled'
  | 'StorageFull' | 'NotDownloadable' | 'LocalFile'
  | 'DownloadFolderMissing' | 'SecureStorage' | 'Unknown';

export interface AppError {
  code: ErrorCode;
  /** Chi tiết kỹ thuật, không chứa token hoặc tên file */
  detail: string;
}

export interface FailedItem {
  id: string;
  name: string;
  error: AppError;
}

export interface BatchResult {
  succeeded: string[];
  failed: FailedItem[];
  /** Folder phải tạo lại ở nơi đến; folder cũ vẫn ở trong folder của người khác */
  leftBehind: string[];
}

export type LogAction = 'trash' | 'restore' | 'move' | 'merge';

/** Một mục không thao tác được. at là mili giây Unix. */
export interface LogEntry {
  at: number;
  action: LogAction;
  name: string;
  location: string;
  error: AppError;
}

export type Preview =
  /** lowRes: chỉ có ảnh thu nhỏ lưu sẵn trong file PSD */
  | { kind: 'image'; dataUrl: string; lowRes: boolean }
  | { kind: 'text'; text: string; truncated: boolean }
  /** Địa chỉ phát lấy từ DriveService.videoUrl */
  | { kind: 'video' }
  | { kind: 'unavailable' };

export type TransferState = 'waiting' | 'running' | 'done' | 'failed' | 'cancelled';

/** Một file hoặc folder đang tải; folder gộp tiến độ của mọi file bên trong */
export interface Transfer {
  id: number;
  direction: 'download' | 'upload';
  state: TransferState;
  name: string;
  isFolder: boolean;
  bytes: number;
  /** 0 khi chưa biết, ví dụ Google Docs */
  totalBytes: number;
  doneFiles: number;
  totalFiles: number;
  error: AppError | null;
  failed: FailedItem[];
  /** File giống hệt đã có trên Drive nên không tải lại */
  unchanged: number;
  /** File trên Drive được thay bằng bản mới hơn */
  replaced: number;
  /** File khác nội dung không tải lên vì bản trên Drive mới hơn */
  outdated: FailedItem[];
  /** Đã có file trên máy để mở thư mục chứa nó */
  canReveal: boolean;
}

/** Khi file tải lên trùng tên nhưng khác nội dung với file trên Drive */
export type ConflictPolicy = 'keepNewer' | 'keepBoth';

/** File vừa chọn hoặc kéo thả, chờ chọn folder đích. Đường dẫn chỉ nằm bên Rust. */
export interface UploadDraft {
  id: number;
  names: string[];
}

/** Vuốt ngang trên touchpad. progress từ 0 đến 1; completed là đã kéo hết rồi mới nhả tay */
export type Swipe =
  | { phase: 'move'; direction: 'back' | 'forward'; progress: number }
  | { phase: 'end'; direction: 'back' | 'forward'; completed: boolean };

export type FileDrag =
  | { phase: 'enter'; count: number }
  | { phase: 'leave' }
  | { phase: 'drop'; draft: UploadDraft };
