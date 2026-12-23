use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ErrorCode {
    NotConfigured,
    SignInCancelled,
    SignInTimeout,
    AuthExpired,
    Offline,
    RateLimited,
    PermissionDenied,
    NotFound,
    BadRequest,
    ScanCancelled,
    NotScanned,
    KeepFileChanged,
    InvalidSelection,
    InvalidMove,
    MoveBlocked,
    FolderNotEmpty,
    NestedFolders,
    NameTaken,
    OlderThanDrive,
    PreviewCancelled,
    StorageFull,
    NotDownloadable,
    LocalFile,
    DownloadFolderMissing,
    SecureStorage,
    Unknown,
}

/// Lỗi gửi ra giao diện. `detail` không được chứa token hoặc tên file.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, thiserror::Error)]
#[error("{code:?}: {detail}")]
pub struct AppError {
    pub code: ErrorCode,
    pub detail: String,
}

pub type Result<T> = std::result::Result<T, AppError>;

impl AppError {
    pub fn new(code: ErrorCode, detail: impl Into<String>) -> Self {
        Self { code, detail: detail.into() }
    }
}

/// Lỗi đọc ghi file trên máy; chỉ giữ loại lỗi vì thông báo gốc có thể chứa đường dẫn.
impl From<std::io::Error> for AppError {
    fn from(error: std::io::Error) -> Self {
        Self::new(ErrorCode::LocalFile, error.kind().to_string())
    }
}

impl From<reqwest::Error> for AppError {
    fn from(error: reqwest::Error) -> Self {
        // Bỏ URL vì có thể chứa id file hoặc tham số đăng nhập.
        let error = error.without_url();
        let code = if error.is_connect() || error.is_timeout() || error.is_request() {
            ErrorCode::Offline
        } else {
            ErrorCode::Unknown
        };
        Self::new(code, error.to_string())
    }
}
