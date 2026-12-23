//! Xem trước một file. Chỉ đọc nên không cần chờ quét hoặc xoá.
use std::sync::Arc;

use futures::FutureExt;

use super::Workspace;
use crate::{
    drive::{client::{DriveClient, LARGE_THUMBNAIL, SMALL_THUMBNAIL, ZOOM_THUMBNAIL}, models::DriveFile},
    dto::Preview,
    error::{AppError, ErrorCode, Result},
    media::stream::VideoStream,
    preview::{self, psd, Kind},
};

impl Workspace {
    pub async fn preview(&self, id: &str) -> Result<Preview> {
        let file = self.read(|data| {
            let file = data.index.get(id).filter(|f| !f.is_folder());
            file.cloned().ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy file"))
        })?;
        let client = self.client()?;
        self.previewing
            .run(build(&client, &file))
            .await
            .unwrap_or_else(|| Err(AppError::new(ErrorCode::PreviewCancelled, "đã đóng xem trước")))
    }

    /// (kiểu file, kích thước) của một video đã quét.
    pub fn video(&self, id: &str) -> Result<(String, u64)> {
        self.read(|data| {
            let file = data.index.get(id).filter(|f| matches!(preview::kind(f), Kind::Video) && f.size > 0);
            file.map(|f| (f.mime_type.clone(), f.size))
                .ok_or_else(|| AppError::new(ErrorCode::NotFound, "không phải video"))
        })
    }

    pub async fn video_part(&self, id: &str, start: u64, len: u64) -> Result<Vec<u8>> {
        self.video_stream(id)?.read(start, len).await
    }

    /// Khung hình của Google để hiện trong lúc chờ; không có cũng không sao.
    pub async fn video_poster(&self, id: &str) -> Result<Option<String>> {
        self.video(id)?;
        self.google_image(id, LARGE_THUMBNAIL).await
    }

    /// Ảnh nhỏ cho dạng xem lưới; None nếu Google không có.
    pub async fn thumbnail(&self, id: &str) -> Result<Option<String>> {
        self.file_image(id, SMALL_THUMBNAIL).await
    }

    /// Ảnh nét hơn bản xem trước, chỉ tải khi người dùng phóng to.
    pub async fn large_image(&self, id: &str) -> Result<Option<String>> {
        self.file_image(id, ZOOM_THUMBNAIL).await
    }

    async fn file_image(&self, id: &str, max_side: u32) -> Result<Option<String>> {
        self.read(|data| match data.index.get(id) {
            Some(file) if !file.is_folder() => Ok(()),
            _ => Err(AppError::new(ErrorCode::NotFound, "không tìm thấy file")),
        })?;
        self.google_image(id, max_side).await
    }

    async fn google_image(&self, id: &str, max_side: u32) -> Result<Option<String>> {
        Ok(self.client()?.thumbnail(id, max_side).await?.map(|(mime, bytes)| preview::data_url(&mime, &bytes)))
    }

    /// Đóng hộp xem trước: ngừng tải và trả lại bộ nhớ.
    pub fn cancel_preview(&self) {
        self.previewing.cancel();
        self.close_video();
    }

    pub(super) fn close_video(&self) {
        if let Some((_, video)) = self.watching.lock().expect("video lock").take() {
            video.close();
        }
    }

    /// Mỗi lúc chỉ xem một video. File vừa được sửa trên Drive thì mở lại từ đầu.
    fn video_stream(&self, id: &str) -> Result<Arc<VideoStream>> {
        let client = self.client()?;
        let (size, key) = self.read(|data| {
            let file = data.index.get(id).ok_or_else(|| AppError::new(ErrorCode::NotFound, "video không còn"))?;
            Ok((file.size, format!("{id}@{}", file.modified_time.as_deref().unwrap_or_default())))
        })?;
        let mut watching = self.watching.lock().expect("video lock");
        if let Some((_, video)) = watching.as_ref().filter(|(current, _)| *current == key) {
            return Ok(video.clone());
        }
        let id = id.to_owned();
        let open = move |start| {
            let (client, id) = (client.clone(), id.clone());
            async move { client.stream(&id, start).await }.boxed()
        };
        let video = Arc::new(VideoStream::new(size, Box::new(open)));
        if let Some((_, previous)) = watching.replace((key, video.clone())) {
            previous.close();
        }
        Ok(video)
    }
}

async fn build(client: &DriveClient, file: &DriveFile) -> Result<Preview> {
    let kind = preview::kind(file);
    if matches!(kind, Kind::Text) {
        let len = file.size.min(preview::MAX_TEXT);
        let bytes = if len == 0 { Vec::new() } else { client.content(&file.id, 0, len).await? };
        return Ok(preview::text(&bytes, file.size > len));
    }
    if matches!(kind, Kind::Video) && file.size > 0 {
        return Ok(Preview::Video);
    }
    // Ảnh của Google nhẹ nhất và có cho cả PDF, video, Google Docs; thiếu thì mới tải nội dung.
    match client.thumbnail(&file.id, LARGE_THUMBNAIL).await {
        Ok(Some((mime, bytes))) => return Ok(preview::image(&mime, &bytes)),
        Ok(None) => {}
        Err(error) if matches!(error.code, ErrorCode::Unknown | ErrorCode::BadRequest | ErrorCode::RateLimited) => {}
        Err(error) => return Err(error),
    }
    match kind {
        Kind::WebImage if (1..=preview::MAX_ORIGINAL_IMAGE).contains(&file.size) => {
            let bytes = client.content(&file.id, 0, file.size).await?;
            Ok(preview::image(&file.mime_type, &bytes))
        }
        Kind::Photoshop => photoshop(client, file).await,
        _ => Ok(Preview::Unavailable),
    }
}

async fn photoshop(client: &DriveClient, file: &DriveFile) -> Result<Preview> {
    let picture = match psd::load(&Remote { client, id: &file.id }, file.size).await {
        Ok(picture) => picture,
        // File hỏng: không phải lỗi để người dùng thử lại
        Err(error) if matches!(error.code, ErrorCode::Unknown | ErrorCode::BadRequest) => None,
        Err(error) => return Err(error),
    };
    Ok(match picture {
        Some(psd::Picture::Composite(jpeg)) => preview::image("image/jpeg", &jpeg),
        Some(psd::Picture::Thumbnail(jpeg)) => match preview::image("image/jpeg", &jpeg) {
            Preview::Image { data_url, .. } => Preview::Image { data_url, low_res: true },
            other => other,
        },
        None => Preview::Unavailable,
    })
}

struct Remote<'a> {
    client: &'a DriveClient,
    id: &'a str,
}

impl psd::Source for Remote<'_> {
    async fn read(&self, start: u64, len: u64) -> Result<Vec<u8>> {
        self.client.content(self.id, start, len).await
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::{analysis::testing::*, workspace::testing::scanned};

    fn typed(mime: &str, size: u64) -> DriveFile {
        DriveFile { mime_type: mime.into(), ..file("x", "R", size) }
    }

    async fn thumbnail_link(server: &MockServer, body: serde_json::Value) {
        Mock::given(path("/files/x")).and(query_param("fields", "thumbnailLink"))
            .respond_with(ResponseTemplate::new(200).set_body_json(body)).mount(server).await;
    }

    async fn content(server: &MockServer, bytes: &[u8]) {
        Mock::given(path("/files/x")).and(query_param("alt", "media"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(bytes)).mount(server).await;
    }

    #[tokio::test]
    async fn zooming_asks_for_a_sharper_image() {
        let (server, workspace, _dir) = scanned(vec![typed("image/jpeg", 9)]).await;
        thumbnail_link(&server, json!({"thumbnailLink": format!("{}/img=s220", server.uri())})).await;
        Mock::given(path("/img=s4096"))
            .respond_with(ResponseTemplate::new(200).set_body_raw(b"abc".to_vec(), "image/jpeg")).expect(1).mount(&server).await;
        assert_eq!(workspace.large_image("x").await.unwrap().unwrap(), "data:image/jpeg;base64,YWJj");
        assert_eq!(workspace.large_image("missing").await.unwrap_err().code, ErrorCode::NotFound);
    }

    #[tokio::test]
    async fn uses_a_larger_google_thumbnail() {
        let (server, workspace, _dir) = scanned(vec![typed("application/pdf", 9)]).await;
        thumbnail_link(&server, json!({"thumbnailLink": format!("{}/img=s220", server.uri())})).await;
        Mock::given(path("/img=s1600"))
            .respond_with(ResponseTemplate::new(200).set_body_raw(b"abc".to_vec(), "image/png")).mount(&server).await;
        let expected = Preview::Image { data_url: "data:image/png;base64,YWJj".into(), low_res: false };
        assert_eq!(workspace.preview("x").await.unwrap(), expected);
        Mock::given(path("/img=s400"))
            .respond_with(ResponseTemplate::new(200).set_body_raw(b"abc".to_vec(), "image/png")).mount(&server).await;
        assert_eq!(workspace.thumbnail("x").await.unwrap().as_deref(), Some("data:image/png;base64,YWJj"));
        assert_eq!(workspace.thumbnail("missing").await.unwrap_err().code, ErrorCode::NotFound);
    }

    #[tokio::test]
    async fn never_follows_links_outside_google() {
        let (server, workspace, _dir) = scanned(vec![typed("application/pdf", 9)]).await;
        thumbnail_link(&server, json!({"thumbnailLink": "https://evil.example/img=s220"})).await;
        assert_eq!(workspace.preview("x").await.unwrap(), Preview::Unavailable);
    }

    #[tokio::test]
    async fn videos_open_without_waiting_for_the_network() {
        let (server, workspace, _dir) = scanned(vec![typed("video/mp4", 9)]).await;
        assert_eq!(workspace.preview("x").await.unwrap(), Preview::Video);
        assert!(server.received_requests().await.unwrap().is_empty());
        thumbnail_link(&server, json!({})).await;
        assert_eq!(workspace.video_poster("x").await.unwrap(), None);
    }

    #[tokio::test]
    async fn trashed_images_can_be_viewed() {
        let trashed = DriveFile { trashed: true, explicitly_trashed: true, ..typed("image/jpeg", 3) };
        let (server, workspace, _dir) = scanned(vec![trashed]).await;
        // Google có thể không còn giữ ảnh thu nhỏ, khi đó phải đọc ảnh gốc
        thumbnail_link(&server, json!({})).await;
        content(&server, b"jpg").await;
        assert!(matches!(workspace.preview("x").await.unwrap(), Preview::Image { low_res: false, .. }));
    }

    #[tokio::test]
    async fn reads_text_and_empty_files() {
        let (server, workspace, _dir) = scanned(vec![typed("text/plain", 5)]).await;
        content(&server, "chào".as_bytes()).await;
        assert_eq!(workspace.preview("x").await.unwrap(), Preview::Text { text: "chào".into(), truncated: false });
        let (_server, workspace, _dir) = scanned(vec![typed("text/plain", 0)]).await;
        assert_eq!(workspace.preview("x").await.unwrap(), Preview::Text { text: String::new(), truncated: false });
    }

    #[tokio::test]
    async fn broken_psd_is_unavailable_and_folders_are_rejected() {
        let (server, workspace, _dir) = scanned(vec![typed("image/vnd.adobe.photoshop", 9), folder("d", "R")]).await;
        thumbnail_link(&server, json!({})).await;
        content(&server, b"not a psd").await;
        assert_eq!(workspace.preview("x").await.unwrap(), Preview::Unavailable);
        assert_eq!(workspace.preview("d").await.unwrap_err().code, ErrorCode::NotFound);
    }
}
