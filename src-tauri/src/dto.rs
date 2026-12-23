//! Hợp đồng dữ liệu với giao diện (src/types/drive.ts). Sửa bên này thì sửa cả bên kia.
use serde::{Deserialize, Serialize};

use crate::error::AppError;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PathSegment {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveItem {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    pub is_folder: bool,
    pub size: u64,
    pub modified_time: Option<String>,
    pub path: Vec<PathSegment>,
    pub shared: bool,
    pub can_trash: bool,
    pub can_move: bool,
    /// Có vẻ thuộc mục "Máy tính" trên Drive, tức folder đồng bộ từ một máy
    pub synced: bool,
    pub file_count: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page<T> {
    pub items: Vec<T>,
    pub total: usize,
    pub total_size: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Account {
    pub name: String,
    pub email: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Session {
    pub configured: bool,
    pub account: Option<Account>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SignOutResult {
    pub revoked: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Quota {
    pub limit: Option<u64>,
    pub usage: u64,
    pub drive_usage: u64,
    pub trash_usage: u64,
    pub other_usage: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub quota: Quota,
    pub updated_at: Option<i64>,
    pub file_count: usize,
    pub folder_count: usize,
    pub files_size: u64,
    pub duplicate_groups: usize,
    pub duplicate_reclaimable: u64,
    pub trash_count: usize,
    pub large_file_count: usize,
    pub large_file_size: u64,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct ScanProgress {
    pub items: usize,
    pub bytes: u64,
}

/// Đếm theo mục: một folder chuyển nguyên khối là một mục.
#[derive(Debug, Clone, Default, Serialize)]
pub struct BatchProgress {
    pub done: usize,
    pub failed: usize,
    pub total: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FileCategory {
    All,
    Video,
    Image,
    Audio,
    Document,
    Archive,
    Other,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SortKey {
    Size,
    Name,
    ModifiedTime,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileQuery {
    pub search: String,
    pub category: FileCategory,
    pub min_size: u64,
    pub sort_by: SortKey,
    pub descending: bool,
    pub offset: usize,
    pub limit: usize,
}

/// Phần thông tin không có trong kết quả quét; None là Drive không có.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemDetails {
    pub created_time: Option<String>,
    pub last_editor: Option<String>,
    pub description: Option<String>,
    pub md5: Option<String>,
    pub width: Option<u64>,
    pub height: Option<u64>,
    pub duration_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FolderView {
    pub folder: DriveItem,
    pub children: Page<DriveItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DuplicateGroup {
    pub key: String,
    pub size: u64,
    pub files: Vec<DriveItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicatePage {
    pub groups: Vec<DuplicateGroup>,
    pub total_groups: usize,
    pub reclaimable: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashPreview {
    pub items: Vec<DriveItem>,
    pub total_size: u64,
    pub shared_count: usize,
    pub folder_count: usize,
}

/// Một id: gộp với các folder cùng tên bên cạnh. Nhiều id: gộp đúng các folder đó.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeTarget {
    pub folder_ids: Vec<String>,
    /// Không có thì giữ folder nhiều mục nhất
    pub keep_id: Option<String>,
}

/// Các folder cùng tên trong một folder; `folder` là cái được giữ, `count` gồm cả nó.
#[derive(Debug, Clone, Serialize)]
pub struct MergeGroup {
    pub folder: DriveItem,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MergePreview {
    /// Chỉ gồm các nhóm đầu; `group_count` là số thật
    pub groups: Vec<MergeGroup>,
    pub group_count: usize,
    pub removed_count: usize,
    pub move_count: usize,
    /// File trùng tên và giống hệt nội dung, sẽ vào thùng rác
    pub copy_count: usize,
    pub shared_count: usize,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateSelection {
    pub keep_id: String,
    pub trash_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FailedItem {
    pub id: String,
    pub name: String,
    pub error: AppError,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchResult {
    pub succeeded: Vec<String>,
    pub failed: Vec<FailedItem>,
    /// Folder phải tạo lại ở nơi đến; folder cũ vẫn ở trong folder của người khác
    pub left_behind: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LogAction {
    Trash,
    Restore,
    Move,
    Merge,
}

/// Một mục không thao tác được. `at` là mili giây Unix.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub at: i64,
    pub action: LogAction,
    pub name: String,
    pub location: String,
    pub error: AppError,
}

/// Nội dung xem trước đã sẵn sàng để hiện; không kèm liên kết hay token của Google.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Preview {
    /// `low_res`: chỉ có ảnh thu nhỏ lưu sẵn trong file PSD
    Image { data_url: String, low_res: bool },
    Text { text: String, truncated: bool },
    /// Giao diện tự phát qua giao thức "media"
    Video,
    Unavailable,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TransferDirection {
    Download,
    Upload,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TransferState {
    Waiting,
    Running,
    Done,
    Failed,
    Cancelled,
}

/// Một file hoặc folder đang tải; folder gộp tiến độ của mọi file bên trong.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Transfer {
    pub id: u32,
    pub direction: TransferDirection,
    pub state: TransferState,
    pub name: String,
    pub is_folder: bool,
    pub bytes: u64,
    /// 0 khi chưa biết, ví dụ Google Docs
    pub total_bytes: u64,
    pub done_files: usize,
    pub total_files: usize,
    pub error: Option<AppError>,
    pub failed: Vec<FailedItem>,
    /// File giống hệt đã có trên Drive nên không tải lại
    pub unchanged: usize,
    /// File trên Drive được thay bằng bản mới hơn
    pub replaced: usize,
    /// File khác nội dung không tải lên vì bản trên Drive mới hơn
    pub outdated: Vec<FailedItem>,
    /// Đã có file trên máy để mở thư mục chứa nó
    pub can_reveal: bool,
}

/// Khi file tải lên trùng tên nhưng khác nội dung với file trên Drive.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConflictPolicy {
    KeepNewer,
    KeepBoth,
}

/// Các file người dùng vừa chọn, chờ chọn folder đích. Đường dẫn chỉ nằm bên Rust.
#[derive(Debug, Clone, Serialize)]
pub struct UploadDraft {
    pub id: u32,
    pub names: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "phase", rename_all = "camelCase")]
pub enum FileDrag {
    Enter { count: usize },
    Leave,
    Drop { draft: UploadDraft },
}
