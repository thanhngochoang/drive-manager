//! Tải xuống và tải lên file lớn, tự nối tiếp khi mạng gián đoạn.
use std::{path::Path, time::Duration};

use reqwest::{
    header::{CONTENT_RANGE, LOCATION, RANGE},
    Method, Response, StatusCode,
};
use serde_json::json;
use tokio::{
    fs::File,
    io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt, BufWriter, SeekFrom},
    time::timeout,
};

use super::{
    client::{DriveClient, FILE_FIELDS},
    models::{DriveFile, FOLDER_MIME},
    retry::{Failure, MAX_RETRIES},
};
use crate::error::{AppError, ErrorCode, Result};

/// Google yêu cầu bội số của 256 KB.
const CHUNK: u64 = 8 << 20;
const CHUNK_TIMEOUT: Duration = Duration::from_secs(10 * 60);
const WHOLE_FILE_TIMEOUT: Duration = Duration::from_secs(24 * 60 * 60);
/// Gom dữ liệu trước khi ghi, để không gọi ổ đĩa cho từng gói mạng nhỏ.
const WRITE_BUFFER: usize = 1 << 20;
/// Không nhận được byte nào trong khoảng này thì coi như mất kết nối.
const STALLED: Duration = Duration::from_secs(60);

pub struct NewUpload<'a> {
    pub path: &'a Path,
    pub name: String,
    pub parent: &'a str,
    /// File trên Drive sẽ nhận nội dung này làm phiên bản mới, giữ nguyên tên và chỗ nằm
    pub replaces: Option<&'a str>,
    pub modified_time: Option<String>,
}

impl DriveClient {
    /// Ghi nội dung vào `path`. `export` là định dạng xuất cho file Google. `progress` nhận tổng số byte đã có.
    pub async fn download(
        &self,
        id: &str,
        export: Option<&str>,
        path: &Path,
        progress: impl Fn(u64) + Send + Sync,
    ) -> Result<()> {
        let url = match export {
            Some(_) => format!("{}/files/{id}/export", self.base),
            None => format!("{}/files/{id}", self.base),
        };
        let mut out = BufWriter::with_capacity(WRITE_BUFFER, File::create(path).await?);
        let (mut at, mut attempt) = (0, 0);
        loop {
            let response = self
                .send_to(Method::GET, &url, MAX_RETRIES, |r| {
                    let r = r.timeout(WHOLE_FILE_TIMEOUT);
                    let r = match export {
                        Some(mime) => r.query(&[("mimeType", mime)]),
                        None => r.query(&[("alt", "media")]),
                    };
                    if at > 0 { r.header(RANGE, format!("bytes={at}-")) } else { r }
                })
                .await?;
            if at > 0 && response.status() != StatusCode::PARTIAL_CONTENT {
                // Bản xuất không hỗ trợ tải tiếp, nên làm lại từ đầu
                at = 0;
                out.seek(SeekFrom::Start(0)).await?;
                out.get_ref().set_len(0).await?;
            }
            let before = at;
            if receive(response, &mut out, &mut at, &progress).await? {
                out.flush().await?;
                return Ok(());
            }
            attempt = if at > before { 0 } else { attempt + 1 };
            if attempt > MAX_RETRIES {
                return Err(interrupted());
            }
            tokio::time::sleep(self.retry_base * 2u32.pow(attempt)).await;
        }
    }

    pub async fn create_folder(&self, name: &str, parent: &str) -> Result<DriveFile> {
        let body = json!({ "name": name, "parents": [parent], "mimeType": FOLDER_MIME });
        self.json(Method::POST, "/files", |r| r.query(&[("fields", FILE_FIELDS)]).json(&body)).await
    }

    pub async fn upload(&self, new: NewUpload<'_>, progress: impl Fn(u64) + Send + Sync) -> Result<DriveFile> {
        let mut file = File::open(new.path).await?;
        let size = file.metadata().await?.len();
        let session = self.start_upload(&new, size).await?;
        let (mut at, mut attempt) = (0, 0);
        loop {
            let chunk = read_chunk(&mut file, at, size).await?;
            let range = match chunk.len() as u64 {
                0 => format!("bytes */{size}"),
                len => format!("bytes {at}-{}/{size}", at + len - 1),
            };
            let failure = match self.put(&session, range, chunk).await {
                Ok(Sent::Done(file)) => {
                    progress(size);
                    return Ok(*file);
                }
                Ok(Sent::Partial(next)) if next > at => {
                    (at, attempt) = (next, 0);
                    progress(at);
                    continue;
                }
                Ok(Sent::Partial(_)) => Failure { error: interrupted(), retryable: true, retry_after: None },
                Err(failure) => failure,
            };
            if !failure.retryable || attempt == MAX_RETRIES {
                return Err(failure.error);
            }
            tokio::time::sleep(failure.wait(attempt, self.retry_base)).await;
            attempt += 1;
            // Hỏi Google đã nhận đến đâu, vì phần vừa gửi có thể đã tới nơi
            match self.put(&session, format!("bytes */{size}"), Vec::new()).await {
                Ok(Sent::Done(file)) => {
                    progress(size);
                    return Ok(*file);
                }
                Ok(Sent::Partial(next)) => at = next,
                Err(failure) if failure.retryable => {}
                Err(failure) => return Err(failure.error),
            }
        }
    }

    /// Mở phiên tải lên; file chỉ xuất hiện trên Drive khi đã gửi đủ.
    async fn start_upload(&self, new: &NewUpload<'_>, size: u64) -> Result<String> {
        let mut url = url::Url::parse(&self.base).map_err(|_| broken_session())?;
        let files = format!("/upload{}/files", url.path().trim_end_matches('/'));
        let (method, path, mut body) = match new.replaces {
            Some(id) => (Method::PATCH, format!("{files}/{id}"), json!({})),
            None => (Method::POST, files, json!({ "name": new.name, "parents": [new.parent] })),
        };
        url.set_path(&path);
        if let Some(time) = &new.modified_time {
            body["modifiedTime"] = json!(time);
        }
        let response = self
            .send_to(method, url.as_str(), MAX_RETRIES, |r| {
                r.query(&[("uploadType", "resumable"), ("fields", FILE_FIELDS)])
                    .header("X-Upload-Content-Length", size)
                    .json(&body)
            })
            .await?;
        response
            .headers()
            .get(LOCATION)
            .and_then(|v| v.to_str().ok())
            .filter(|link| self.is_trusted(link))
            .map(str::to_owned)
            .ok_or_else(broken_session)
    }

    async fn put(&self, session: &str, range: String, chunk: Vec<u8>) -> std::result::Result<Sent, Failure> {
        let request = self.http.put(session).header(CONTENT_RANGE, range).timeout(CHUNK_TIMEOUT).body(chunk);
        let response = request.send().await.map_err(Failure::from_transport)?;
        match response.status() {
            StatusCode::PERMANENT_REDIRECT => {
                // "bytes=0-42" nghĩa là đã nhận 43 byte; thiếu header nghĩa là chưa nhận gì
                let last = response.headers().get(RANGE).and_then(|v| v.to_str().ok()?.rsplit('-').next()?.parse().ok());
                Ok(Sent::Partial(last.map_or(0, |last: u64| last + 1)))
            }
            status if status.is_success() => response.json().await.map(|file| Sent::Done(Box::new(file))).map_err(Failure::from_transport),
            _ => Err(Failure::from_response(response).await),
        }
    }
}

enum Sent {
    Partial(u64),
    Done(Box<DriveFile>),
}

/// Trả true khi đã nhận đủ, false khi kết nối đứt giữa chừng.
async fn receive(mut response: Response, out: &mut BufWriter<File>, at: &mut u64, progress: &impl Fn(u64)) -> Result<bool> {
    let expected = response.content_length().map(|rest| *at + rest);
    loop {
        match timeout(STALLED, response.chunk()).await {
            Ok(Ok(Some(chunk))) => {
                out.write_all(&chunk).await?;
                *at += chunk.len() as u64;
                progress(*at);
            }
            Ok(Ok(None)) => return Ok(expected.is_none_or(|expected| expected == *at)),
            _ => return Ok(false),
        }
    }
}

async fn read_chunk(file: &mut File, at: u64, size: u64) -> Result<Vec<u8>> {
    let mut chunk = vec![0; CHUNK.min(size - at.min(size)) as usize];
    file.seek(SeekFrom::Start(at)).await?;
    file.read_exact(&mut chunk).await?;
    Ok(chunk)
}

fn interrupted() -> AppError {
    AppError::new(ErrorCode::Offline, "kết nối bị ngắt nhiều lần")
}

fn broken_session() -> AppError {
    AppError::new(ErrorCode::Unknown, "Drive không mở được phiên tải lên")
}

#[cfg(test)]
mod tests {
    use std::sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    };

    use wiremock::{matchers::*, Mock, MockServer, Request, Respond, ResponseTemplate};

    use super::*;

    async fn server() -> MockServer {
        let server = MockServer::start().await;
        Mock::given(path("/token"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "a", "expires_in": 3600})))
            .mount(&server)
            .await;
        server
    }

    /// Google giả: lần gửi đầu chỉ nhận một phần, lần thứ hai lỗi 503, sau đó bình thường.
    #[derive(Default)]
    struct Session {
        received: Mutex<Vec<u8>>,
        calls: AtomicU64,
    }

    impl Respond for &'static Session {
        fn respond(&self, request: &Request) -> ResponseTemplate {
            let range = request.headers["content-range"].to_str().unwrap().strip_prefix("bytes ").unwrap().to_owned();
            let (span, size) = range.split_once('/').unwrap();
            let size: usize = size.parse().unwrap();
            let mut received = self.received.lock().unwrap();
            if span != "*" {
                let start: usize = span.split('-').next().unwrap().parse().unwrap();
                assert_eq!(start, received.len(), "gửi trùng hoặc bỏ sót");
                match self.calls.fetch_add(1, Ordering::Relaxed) {
                    0 => received.extend(&request.body[..256 << 10]),
                    1 => return ResponseTemplate::new(503),
                    _ => received.extend(&request.body),
                }
            }
            if received.len() == size {
                return ResponseTemplate::new(200).set_body_json(json!({"id": "new"}));
            }
            let partial = ResponseTemplate::new(308);
            if received.is_empty() { partial } else { partial.insert_header("range", format!("bytes=0-{}", received.len() - 1)) }
        }
    }

    async fn upload(content: &[u8], session: &'static Session) -> Result<DriveFile> {
        let server = server().await;
        Mock::given(method("POST")).and(path("/upload/files"))
            .respond_with(ResponseTemplate::new(200).insert_header("location", format!("{}/session", server.uri())))
            .mount(&server).await;
        Mock::given(method("PUT")).and(path("/session")).respond_with(session).mount(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("a.bin");
        std::fs::write(&source, content).unwrap();
        let new = NewUpload { path: &source, name: "a.bin".into(), parent: "R", replaces: None, modified_time: None };
        DriveClient::for_test(&server.uri()).upload(new, |_| ()).await
    }

    #[tokio::test]
    async fn upload_resumes_from_what_google_received() {
        let content: Vec<u8> = (0..(10 << 20) + 5).map(|i: u32| i as u8).collect();
        let session = Box::leak(Box::<Session>::default());
        assert_eq!(upload(&content, session).await.unwrap().id, "new");
        assert!(*session.received.lock().unwrap() == content);
    }

    #[tokio::test]
    async fn uploads_empty_files() {
        assert_eq!(upload(b"", Box::leak(Box::<Session>::default())).await.unwrap().id, "new");
    }

    #[tokio::test]
    async fn never_uploads_to_a_foreign_host() {
        let server = server().await;
        Mock::given(path("/upload/files"))
            .respond_with(ResponseTemplate::new(200).insert_header("location", "https://evil.example/x")).mount(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("a");
        std::fs::write(&source, "x").unwrap();
        let new = NewUpload { path: &source, name: "a".into(), parent: "R", replaces: None, modified_time: None };
        assert!(DriveClient::for_test(&server.uri()).upload(new, |_| ()).await.is_err());
    }

    /// Máy chủ tự ngắt kết nối sau 5 byte ở lần đầu.
    #[tokio::test]
    async fn download_continues_after_a_dropped_connection() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let flaky = format!("http://{}", listener.local_addr().unwrap());
        let served = tokio::spawn(async move {
            let mut requests = Vec::new();
            for reply in [
                "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: 38\r\n\r\n{\"access_token\":\"a\",\"expires_in\":3600}",
                "HTTP/1.1 200 OK\r\ncontent-length: 11\r\n\r\nhello",
                "HTTP/1.1 206 Partial Content\r\ncontent-length: 6\r\n\r\n world",
            ] {
                let (mut stream, _) = listener.accept().await.unwrap();
                let mut buffer = vec![0; 4096];
                let len = stream.read(&mut buffer).await.unwrap();
                requests.push(String::from_utf8_lossy(&buffer[..len]).to_lowercase());
                stream.write_all(reply.as_bytes()).await.unwrap();
                stream.shutdown().await.unwrap();
            }
            requests
        });
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a");
        DriveClient::for_test(&flaky).download("x", None, &target, |_| ()).await.unwrap();
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "hello world");
        assert!(served.await.unwrap()[2].contains("range: bytes=5-"));
    }
}
