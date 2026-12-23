//! Phân loại lỗi HTTP và tính thời gian chờ trước khi thử lại.
use std::time::Duration;

use reqwest::{header::RETRY_AFTER, Response, StatusCode};
use serde::Deserialize;

use crate::error::{AppError, ErrorCode};

pub const MAX_RETRIES: u32 = 5;
const MAX_WAIT: Duration = Duration::from_secs(60);

const NOT_DOWNLOADABLE: [&str; 5] = [
    "fileNotDownloadable",
    "fileNotExportable",
    "exportSizeLimitExceeded",
    "cannotDownloadFile",
    "cannotDownloadAbusiveFile",
];

pub struct Failure {
    pub error: AppError,
    pub retryable: bool,
    pub retry_after: Option<Duration>,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct ErrorBody {
    error: ErrorInfo,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct ErrorInfo {
    message: String,
    errors: Vec<ErrorReason>,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct ErrorReason {
    reason: String,
}

impl Failure {
    pub async fn from_response(response: Response) -> Self {
        let status = response.status();
        let retry_after = response
            .headers()
            .get(RETRY_AFTER)
            .and_then(|v| v.to_str().ok()?.parse().ok())
            .map(Duration::from_secs);
        let body: ErrorBody = response.json().await.unwrap_or_default();
        // Có thể chứa id file nên chỉ in ở bản phát triển, không đưa vào nhật ký
        if cfg!(debug_assertions) {
            eprintln!("[Drive] {status}: {}", body.error.message);
        }
        let reason = body.error.errors.into_iter().next().unwrap_or_default().reason;
        let too_fast = matches!(reason.as_str(), "rateLimitExceeded" | "userRateLimitExceeded");
        let (code, retryable) = match status {
            StatusCode::UNAUTHORIZED => (ErrorCode::AuthExpired, false),
            StatusCode::TOO_MANY_REQUESTS => (ErrorCode::RateLimited, true),
            StatusCode::FORBIDDEN if too_fast => (ErrorCode::RateLimited, true),
            StatusCode::FORBIDDEN if reason == "dailyLimitExceeded" => (ErrorCode::RateLimited, false),
            StatusCode::FORBIDDEN if reason == "accessNotConfigured" => (ErrorCode::NotConfigured, false),
            StatusCode::FORBIDDEN if reason == "storageQuotaExceeded" => (ErrorCode::StorageFull, false),
            StatusCode::FORBIDDEN if NOT_DOWNLOADABLE.contains(&reason.as_str()) => (ErrorCode::NotDownloadable, false),
            StatusCode::FORBIDDEN => (ErrorCode::PermissionDenied, false),
            StatusCode::BAD_REQUEST => (ErrorCode::BadRequest, false),
            StatusCode::NOT_FOUND => (ErrorCode::NotFound, false),
            _ => (ErrorCode::Unknown, status.is_server_error()),
        };
        Self { error: AppError::new(code, format!("Drive trả {status} {reason}")), retryable, retry_after }
    }

    pub fn from_transport(error: reqwest::Error) -> Self {
        let error = AppError::from(error);
        Self { retryable: error.code == ErrorCode::Offline, error, retry_after: None }
    }

    /// Giãn cách tăng gấp đôi, cộng ngẫu nhiên để các yêu cầu không dồn cùng lúc.
    pub fn wait(&self, attempt: u32, base: Duration) -> Duration {
        let backoff = base * 2u32.pow(attempt);
        let jitter = backoff.mul_f64(rand::random_range(0.0..0.5));
        self.retry_after.unwrap_or(backoff + jitter).min(MAX_WAIT)
    }
}
