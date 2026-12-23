import type {
  ConflictPolicy,
  Account, BatchProgress, BatchResult, DriveItem, DuplicateGroup, DuplicatePage, DuplicateSelection, FileDrag, FileQuery, FolderView, ItemSort, ItemDetails, LogEntry, MergePreview, MergeTarget,
  Overview, Page, Preview, ScanProgress, Session, SignOutResult, Swipe, Transfer, TrashPreview, UploadDraft,
} from '../types/drive';

export type OnProgress = (progress: BatchProgress) => void;

/** Cổng duy nhất từ giao diện sang nghiệp vụ. Mọi lỗi được ném ra dưới dạng AppError. */
export interface DriveService {
  getSession(): Promise<Session>;                                              // get_session
  signIn(): Promise<Account>;                                                  // sign_in
  cancelSignIn(): Promise<void>;                                               // cancel_sign_in
  signOut(): Promise<SignOutResult>;                                           // sign_out

  /** Chỉ hỏi phần thay đổi nếu đã có dữ liệu; full thì đọc lại toàn bộ. start_scan { full, onProgress } */
  startScan(full: boolean, onProgress: (progress: ScanProgress) => void): Promise<Overview>;
  cancelScan(): Promise<void>;                                                 // cancel_scan
  getOverview(): Promise<Overview | null>;                                     // get_overview

  listFiles(query: FileQuery): Promise<Page<DriveItem>>;                       // list_files { query }
  /** folderId: "root", "outside" hoặc id folder. list_folder { folderId, sortBy, descending, offset, limit } */
  listFolder(folderId: string, sort: ItemSort, offset: number, limit: number): Promise<FolderView>;
  /** Tìm theo tên, cả trong folder con. search_folder { folderId, search, sortBy, descending, offset, limit } */
  searchFolder(folderId: string, search: string, sort: ItemSort, offset: number, limit: number): Promise<FolderView>;
  /** Chỉ folder con, xếp theo tên. list_subfolders { folderId, offset, limit } */
  listSubfolders(folderId: string, offset: number, limit: number): Promise<FolderView>;
  listDuplicates(offset: number, limit: number): Promise<DuplicatePage>;       // list_duplicates
  listTrash(offset: number, limit: number): Promise<Page<DriveItem>>;          // list_trash
  /** Bên trong một folder đã xoá. list_trash_folder { folderId, offset, limit } */
  listTrashFolder(folderId: string, offset: number, limit: number): Promise<FolderView>;

  previewTrash(ids: string[]): Promise<TrashPreview>;                          // preview_trash { ids }
  trashItems(ids: string[], onProgress?: OnProgress): Promise<BatchResult>;  // trash_items { ids }
  trashDuplicates(selections: DuplicateSelection[], onProgress?: OnProgress): Promise<BatchResult>;  // trash_duplicates { selections }
  restoreItems(ids: string[], onProgress?: OnProgress): Promise<BatchResult>;  // restore_items { ids }
  emptyTrash(): Promise<void>;                                                 // empty_trash
  openInDrive(id: string): Promise<void>;                                      // open_in_drive { id }

  getItemDetails(id: string): Promise<ItemDetails>;                            // get_item_details { id }
  previewFile(id: string): Promise<Preview>;                                   // preview_file { id }
  /** Địa chỉ cho thẻ video; Rust trả từng đoạn nên tua được mà không tải cả file */
  videoUrl(id: string): string;
  /** Khung hình hiện trong lúc chờ; null nếu Google chưa tạo. get_video_poster { id } */
  getVideoPoster(id: string): Promise<string | null>;
  /** Ảnh nét hơn bản xem trước, dùng khi phóng to; null nếu Google không có. get_large_image { id } */
  getLargeImage(id: string): Promise<string | null>;
  /** Ảnh nhỏ cho dạng lưới; null nếu Google không có. get_thumbnail { id } */
  getThumbnail(id: string): Promise<string | null>;
  /** Gọi khi đóng, để ngừng tải và trả lại bộ nhớ */
  cancelPreview(): Promise<void>;                                              // cancel_preview
  /** Đã có folder cùng tên thì trả về folder đó. create_folder { parentId, name } */
  createFolder(parentId: string, name: string): Promise<DriveItem>;
  /** move_items { ids, folderId, onProgress } */
  moveItems(ids: string[], folderId: string, onProgress?: OnProgress): Promise<BatchResult>;
  /** Drive cho trùng tên nhưng app thì không: lỗi NameTaken. rename_item { id, name } */
  renameItem(id: string, name: string): Promise<DriveItem>;
  /** Mọi nhóm folder cùng tên trong cùng một folder; folder nên giữ đứng đầu nhóm. list_same_name_folders */
  listSameNameFolders(): Promise<DuplicateGroup[]>;
  /** Luôn gộp cả các folder cùng tên ở bên trong. preview_merge { targets } */
  previewMerge(targets: MergeTarget[]): Promise<MergePreview>;
  /** Trả về id các folder đã gộp. merge_folders { targets, onProgress } */
  mergeFolders(targets: MergeTarget[], onProgress?: OnProgress): Promise<BatchResult>;
  /** Các mục không xoá, khôi phục, chuyển hoặc gộp được, mới nhất trước */
  getLog(): Promise<LogEntry[]>;
  clearLog(): Promise<void>;

  /** Lưu thẳng vào thư mục tải về; trả về số mục bỏ qua vì đang tải hoặc đã tải. download_items { ids } */
  downloadItems(ids: string[]): Promise<number>;
  getDownloadFolder(): Promise<string>;                                        // get_download_folder
  /** Mở hộp thoại chọn thư mục; trả về thư mục đang dùng. pick_download_folder */
  pickDownloadFolder(): Promise<string>;
  /** Mở hộp thoại chọn file hoặc folder trên máy. pick_upload { folders } */
  pickUpload(folders: boolean): Promise<UploadDraft | null>;
  startUpload(draftId: number, folderId: string, policy: ConflictPolicy): Promise<void>;  // start_upload
  cancelTransfer(id: number): Promise<void>;                                   // cancel_transfer { id }
  retryTransfer(id: number): Promise<void>;                                    // retry_transfer { id }
  clearTransfers(): Promise<void>;                                             // clear_transfers
  revealTransfer(id: number): Promise<void>;                                   // reveal_transfer { id }

  /** Các hàm dưới đây trả về hàm ngừng theo dõi */
  watchTransfers(onChange: (transfers: Transfer[]) => void): () => void;       // watch_transfers
  onFileDrag(handler: (drag: FileDrag) => void): () => void;                   // sự kiện "file-drag"
  /** Nút lùi, tiến trên chuột ở macOS, nơi WebView không báo cho trang */
  onMouseNavigate(handler: (step: 'back' | 'forward') => void): () => void;    // sự kiện "mouse-navigate"
  /** Vuốt ngang trên touchpad của macOS */
  onSwipe(handler: (swipe: Swipe) => void): () => void;                        // sự kiện "swipe"
}
