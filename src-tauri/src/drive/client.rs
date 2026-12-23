use std::time::Duration;

use futures::{stream::{self, BoxStream}, StreamExt};
use reqwest::{
    header::{CONTENT_TYPE, RANGE},
    Method, RequestBuilder, Response, StatusCode,
};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};

use super::{
    models::{About, ChangeList, DriveFile, FileDetails, FileList, StartPageToken},
    retry::{Failure, MAX_RETRIES},
};
use crate::{
    auth::oauth::Authenticator,
    dto::{Account, Quota},
    error::{AppError, ErrorCode, Result},
};

pub const DRIVE_API: &str = "https://www.googleapis.com/drive/v3";
pub(super) const FILE_FIELDS: &str = "id,name,mimeType,parents,size,quotaBytesUsed,md5Checksum,modifiedTime,createdTime,\
                           trashed,explicitlyTrashed,shared,ownedByMe,webViewLink,capabilities(canTrash,canMoveItemWithinDrive)";
const DETAIL_FIELDS: &str = "createdTime,md5Checksum,description,lastModifyingUser(displayName),\
                             imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis)";

/// Cạnh dài nhất của ảnh do Google tạo
pub const LARGE_THUMBNAIL: u32 = 1600;
/// Khi người dùng phóng to ảnh
pub const ZOOM_THUMBNAIL: u32 = 4096;
/// Đủ nét cho một ô lưới trên màn hình Retina
pub const SMALL_THUMBNAIL: u32 = 400;
const MAX_THUMBNAIL: u64 = 20 << 20;
/// Xem trước là thao tác chờ tại chỗ nên không thử lại lâu như khi quét.
const PREVIEW_RETRIES: u32 = 1;
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(300);
/// Tính cả thời gian xem; kết nối đứng yên do `media::stream` tự phát hiện.
const STREAM_TIMEOUT: Duration = Duration::from_secs(6 * 3600);

pub struct DriveClient {
    pub(super) http: reqwest::Client,
    pub auth: Authenticator,
    pub(super) base: String,
    pub(super) retry_base: Duration,
}

impl DriveClient {
    pub fn new(http: reqwest::Client, auth: Authenticator, base: &str) -> Self {
        Self { http, auth, base: base.into(), retry_base: Duration::from_secs(1) }
    }

    #[cfg(test)]
    pub fn for_test(base: &str) -> Self {
        let http = super::http::plain();
        let auth = Authenticator::new(http.clone(), crate::auth::oauth::testing::config(base), "refresh".into());
        Self { retry_base: Duration::from_millis(1), ..Self::new(http, auth, base) }
    }

    pub async fn about(&self) -> Result<(Account, Quota)> {
        let about: About = self
            .json(Method::GET, "/about", |r| r.query(&[("fields", "user(displayName,emailAddress),storageQuota")]))
            .await?;
        let quota = about.storage_quota;
        Ok((
            Account { name: about.user.display_name, email: about.user.email_address },
            Quota {
                limit: quota.limit,
                usage: quota.usage,
                drive_usage: quota.usage_in_drive,
                trash_usage: quota.usage_in_drive_trash,
                other_usage: quota.usage.saturating_sub(quota.usage_in_drive),
            },
        ))
    }

    pub async fn root_id(&self) -> Result<String> {
        let root: DriveFile = self.json(Method::GET, "/files/root", |r| r.query(&[("fields", "id")])).await?;
        Ok(root.id)
    }

    pub async fn get(&self, id: &str) -> Result<DriveFile> {
        self.json(Method::GET, &format!("/files/{id}"), |r| r.query(&[("fields", FILE_FIELDS)])).await
    }

    pub async fn details(&self, id: &str) -> Result<FileDetails> {
        self.json(Method::GET, &format!("/files/{id}"), |r| r.query(&[("fields", DETAIL_FIELDS)])).await
    }

    /// Mốc để lần sau chỉ hỏi những gì thay đổi kể từ lúc này.
    pub async fn change_token(&self) -> Result<String> {
        let token: StartPageToken = self.json(Method::GET, "/changes/startPageToken", |r| r).await?;
        Ok(token.start_page_token)
    }

    pub async fn changes(&self, page_token: &str) -> Result<ChangeList> {
        let fields = format!("nextPageToken,newStartPageToken,changes(fileId,removed,file({FILE_FIELDS}))");
        self.json(Method::GET, "/changes", |r| {
            r.query(&[("pageToken", page_token), ("pageSize", "1000"), ("fields", &fields)])
        })
        .await
    }

    /// Một trang các mục người dùng sở hữu, gồm cả thùng rác. `filter` là điều kiện thêm, có thể rỗng.
    pub async fn list_owned(&self, filter: &str, page_token: Option<&str>) -> Result<FileList> {
        let fields = format!("nextPageToken,files({FILE_FIELDS})");
        let query = format!("'me' in owners{filter}");
        self.json(Method::GET, "/files", |r| {
            let r = r.query(&[("q", query.as_str()), ("pageSize", "1000"), ("fields", &fields)]);
            match page_token {
                Some(token) => r.query(&[("pageToken", token)]),
                None => r,
            }
        })
        .await
    }

    /// Mọi mục nằm ngay trong folder, kể cả của người khác.
    pub async fn child_ids(&self, folder: &str) -> Result<Vec<String>> {
        let query = format!("'{folder}' in parents and trashed=false");
        let mut ids = Vec::new();
        let mut token: Option<String> = None;
        loop {
            let page: FileList = self
                .json(Method::GET, "/files", |r| {
                    let r = r.query(&[("q", query.as_str()), ("pageSize", "1000"), ("fields", "nextPageToken,files(id)")]);
                    match &token {
                        Some(token) => r.query(&[("pageToken", token)]),
                        None => r,
                    }
                })
                .await?;
            ids.extend(page.files.into_iter().map(|file| file.id));
            token = page.next_page_token;
            if token.is_none() {
                return Ok(ids);
            }
        }
    }

    pub async fn set_trashed(&self, id: &str, trashed: bool) -> Result<()> {
        let _: Value = self
            .json(Method::PATCH, &format!("/files/{id}"), |r| {
                r.query(&[("fields", "id")]).json(&json!({ "trashed": trashed }))
            })
            .await?;
        Ok(())
    }

    pub async fn rename(&self, id: &str, name: &str) -> Result<DriveFile> {
        self.json(Method::PATCH, &format!("/files/{id}"), |r| r.query(&[("fields", FILE_FIELDS)]).json(&json!({ "name": name }))).await
    }

    /// Chuyển sang folder khác, trả lại thông tin mới của mục.
    pub async fn set_parent(&self, id: &str, add: &str, remove: &[String]) -> Result<DriveFile> {
        self.json(Method::PATCH, &format!("/files/{id}"), |r| {
            let r = r.query(&[("fields", FILE_FIELDS), ("addParents", add)]).json(&json!({}));
            // File mất folder cha thì không có gì để gỡ
            if remove.is_empty() { r } else { r.query(&[("removeParents", remove.join(","))]) }
        })
        .await
    }

    /// Tải một đoạn nội dung, không bao giờ quá `len` byte.
    pub async fn content(&self, id: &str, start: u64, len: u64) -> Result<Vec<u8>> {
        let range = format!("bytes={start}-{}", start + len.max(1) - 1);
        let url = format!("{}/files/{id}", self.base);
        let response = self
            .send_to(Method::GET, &url, PREVIEW_RETRIES, |r| {
                r.query(&[("alt", "media")]).header(RANGE, &range).timeout(DOWNLOAD_TIMEOUT)
            })
            .await?;
        if start > 0 && response.status() != StatusCode::PARTIAL_CONTENT {
            return Err(AppError::new(ErrorCode::Unknown, "máy chủ không hỗ trợ tải từng phần"));
        }
        read_limited(response, len).await
    }

    /// Nội dung từ `start` tới hết, đọc dần trên một kết nối.
    pub async fn stream(&self, id: &str, start: u64) -> Result<BoxStream<'static, Result<Vec<u8>>>> {
        let url = format!("{}/files/{id}", self.base);
        let response = self
            .send_to(Method::GET, &url, PREVIEW_RETRIES, |r| {
                r.query(&[("alt", "media")]).header(RANGE, format!("bytes={start}-")).timeout(STREAM_TIMEOUT)
            })
            .await?;
        if start > 0 && response.status() != StatusCode::PARTIAL_CONTENT {
            return Err(AppError::new(ErrorCode::Unknown, "máy chủ không hỗ trợ tải từng phần"));
        }
        Ok(stream::try_unfold(response, |mut response| async move {
            // Đứt giữa chừng thì nối lại được, nên coi là lỗi mạng
            let chunk = response.chunk().await.map_err(|e| AppError::new(ErrorCode::Offline, e.without_url().to_string()))?;
            Ok(chunk.map(|chunk| (chunk.into(), response)))
        })
        .boxed())
    }

    /// Ảnh thu nhỏ do Google tạo: (kiểu ảnh, dữ liệu). None nếu Google không có.
    pub async fn thumbnail(&self, id: &str, max_side: u32) -> Result<Option<(String, Vec<u8>)>> {
        let file: DriveFile =
            self.json(Method::GET, &format!("/files/{id}"), |r| r.query(&[("fields", "thumbnailLink")])).await?;
        let Some(link) = file.thumbnail_link.filter(|link| self.is_trusted(link)) else { return Ok(None) };
        let link = match link.rsplit_once("=s") {
            Some((base, size)) if size.bytes().all(|b| b.is_ascii_digit()) => format!("{base}=s{max_side}"),
            _ => link,
        };
        let response = self.send_to(Method::GET, &link, PREVIEW_RETRIES, |r| r).await?;
        let mime = response.headers().get(CONTENT_TYPE).and_then(|v| v.to_str().ok()).unwrap_or_default();
        let mime = mime.split(';').next().unwrap_or_default().trim().to_owned();
        if !mime.starts_with("image/") {
            return Ok(None);
        }
        Ok(Some((mime, read_limited(response, MAX_THUMBNAIL).await?)))
    }

    /// Token chỉ được gửi tới máy chủ của Google.
    pub(super) fn is_trusted(&self, link: &str) -> bool {
        let Ok(url) = url::Url::parse(link) else { return false };
        let google = url
            .host_str()
            .is_some_and(|h| h.ends_with(".googleusercontent.com") || h.ends_with(".google.com"));
        (url.scheme() == "https" && google)
            || url::Url::parse(&self.base).is_ok_and(|base| base.origin() == url.origin())
    }

    /// Xoá vĩnh viễn toàn bộ thùng rác.
    pub async fn empty_trash(&self) -> Result<()> {
        self.send(Method::DELETE, "/files/trash", |r| r).await.map(drop)
    }

    pub(super) async fn json<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        build: impl Fn(RequestBuilder) -> RequestBuilder,
    ) -> Result<T> {
        Ok(self.send(method, path, build).await?.json().await?)
    }

    /// Gửi yêu cầu; làm mới token một lần khi gặp 401 và thử lại các lỗi tạm thời.
    async fn send(
        &self,
        method: Method,
        path: &str,
        build: impl Fn(RequestBuilder) -> RequestBuilder,
    ) -> Result<Response> {
        self.send_to(method, &format!("{}{path}", self.base), MAX_RETRIES, build).await
    }

    pub(super) async fn send_to(
        &self,
        method: Method,
        url: &str,
        retries: u32,
        build: impl Fn(RequestBuilder) -> RequestBuilder,
    ) -> Result<Response> {
        let mut refreshed = false;
        let mut attempt = 0;
        loop {
            let token = self.auth.access_token().await?;
            let request = build(self.http.request(method.clone(), url)).bearer_auth(&token);
            let failure = match request.send().await {
                Ok(response) if response.status().is_success() => return Ok(response),
                Ok(response) if response.status() == StatusCode::UNAUTHORIZED && !refreshed => {
                    refreshed = true;
                    self.auth.reject(&token).await;
                    continue;
                }
                Ok(response) => Failure::from_response(response).await,
                Err(error) => Failure::from_transport(error),
            };
            if !failure.retryable || attempt == retries {
                return Err(failure.error);
            }
            tokio::time::sleep(failure.wait(attempt, self.retry_base)).await;
            attempt += 1;
        }
    }
}

async fn read_limited(mut response: Response, limit: u64) -> Result<Vec<u8>> {
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await? {
        if (body.len() + chunk.len()) as u64 > limit {
            return Err(AppError::new(ErrorCode::Unknown, "nội dung lớn hơn dự kiến"));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

#[cfg(test)]
mod tests {
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::error::ErrorCode;

    async fn server() -> MockServer {
        let server = MockServer::start().await;
        Mock::given(path("/token"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "a", "expires_in": 3600})))
            .mount(&server)
            .await;
        server
    }

    fn forbidden(reason: &str) -> ResponseTemplate {
        ResponseTemplate::new(403).set_body_json(json!({"error": {"errors": [{"reason": reason}]}}))
    }

    #[tokio::test]
    async fn retries_rate_limit_but_not_permission_errors() {
        let server = server().await;
        Mock::given(path("/files/x")).respond_with(forbidden("userRateLimitExceeded")).up_to_n_times(2).mount(&server).await;
        Mock::given(path("/files/x")).respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "x"}))).mount(&server).await;
        Mock::given(path("/files/y")).respond_with(forbidden("insufficientFilePermissions")).expect(1).mount(&server).await;
        let client = DriveClient::for_test(&server.uri());
        client.set_trashed("x", true).await.unwrap();
        assert_eq!(client.set_trashed("y", true).await.unwrap_err().code, ErrorCode::PermissionDenied);
    }

    #[tokio::test]
    async fn gives_up_after_max_retries() {
        let server = server().await;
        Mock::given(path("/files/x")).respond_with(ResponseTemplate::new(503)).expect(u64::from(MAX_RETRIES) + 1).mount(&server).await;
        assert!(DriveClient::for_test(&server.uri()).get("x").await.is_err());
    }

    #[tokio::test]
    async fn refreshes_token_once_on_401() {
        let server = server().await;
        Mock::given(path("/files/x")).respond_with(ResponseTemplate::new(401)).expect(2).mount(&server).await;
        let error = DriveClient::for_test(&server.uri()).get("x").await.unwrap_err();
        assert_eq!(error.code, ErrorCode::AuthExpired);
    }

    #[test]
    fn token_only_goes_to_google() {
        let client = DriveClient::for_test("http://127.0.0.1:1");
        assert!(client.is_trusted("https://lh3.googleusercontent.com/x=s220"));
        for bad in ["http://lh3.googleusercontent.com/x", "https://evilgoogleusercontent.com/x", "https://a.google.com.evil.io/"] {
            assert!(!client.is_trusted(bad), "{bad}");
        }
    }

    #[tokio::test]
    async fn content_never_exceeds_the_requested_length() {
        let server = server().await;
        Mock::given(path("/files/x")).respond_with(ResponseTemplate::new(200).set_body_bytes(vec![0; 100])).mount(&server).await;
        let client = DriveClient::for_test(&server.uri());
        assert_eq!(client.content("x", 0, 100).await.unwrap().len(), 100);
        assert!(client.content("x", 0, 99).await.is_err());
        assert!(client.content("x", 5, 100).await.is_err());
    }

    #[tokio::test]
    async fn parses_quota_text_and_unlimited_accounts() {
        let server = server().await;
        Mock::given(path("/about"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "user": {"displayName": "A", "emailAddress": "a@example.com"},
                "storageQuota": {"usage": "100", "usageInDrive": "70", "usageInDriveTrash": "10"}
            })))
            .mount(&server)
            .await;
        let (_, quota) = DriveClient::for_test(&server.uri()).about().await.unwrap();
        assert_eq!(quota, Quota { limit: None, usage: 100, drive_usage: 70, trash_usage: 10, other_usage: 30 });
    }
}
