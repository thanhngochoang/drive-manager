import type { FileQuery, ItemSort, MergeTarget } from '@/types/drive';

type FileFilter = Omit<FileQuery, 'offset' | 'limit'>;

/** Mọi dữ liệu lấy từ kết quả quét nằm dưới "drive" để làm mới cùng lúc. */
export const queryKeys = {
  session: ['auth', 'session'] as const,
  authNotice: ['auth', 'notice'] as const,
  downloadFolder: ['settings', 'download-folder'] as const,
  drive: ['drive'] as const,
  overview: ['drive', 'overview'] as const,
  files: (filter: FileFilter) => ['drive', 'files', filter] as const,
  folder: (id: string, sort: ItemSort, search: string) => ['drive', 'folder', id, sort.key, sort.descending, search] as const,
  subfolders: (id: string) => ['drive', 'subfolders', id] as const,
  details: (id: string) => ['drive', 'details', id] as const,
  preview: (id: string) => ['preview', id] as const,
  thumbnail: (id: string, version: string | null) => ['thumbnail', id, version] as const,
  videoPoster: (id: string) => ['video-poster', id] as const,
  largeImage: (id: string) => ['large-image', id] as const,
  tree: (id: string, sort: ItemSort, limit: number) => ['drive', 'tree', id, sort.key, sort.descending, limit] as const,
  sameNameFolders: ['drive', 'same-name-folders'] as const,
  mergePreview: (targets: MergeTarget[]) => ['drive', 'merge', targets] as const,
  duplicates: ['drive', 'duplicates'] as const,
  log: ['drive', 'log'] as const,
  trash: ['drive', 'trash'] as const,
  trashFolder: (id: string) => ['drive', 'trash-folder', id] as const,
};
