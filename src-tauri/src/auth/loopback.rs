//! Máy chủ HTTP tạm trên 127.0.0.1, chỉ để nhận kết quả đăng nhập từ trình duyệt.
use std::time::Duration;

use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    time::timeout,
};

use crate::error::{AppError, ErrorCode, Result};

const MAX_REQUEST: usize = 16 * 1024;
const READ_TIMEOUT: Duration = Duration::from_secs(5);

pub struct Loopback {
    listener: TcpListener,
    pub redirect_uri: String,
}

impl Loopback {
    pub async fn bind() -> Result<Self> {
        let unknown = |e: std::io::Error| AppError::new(ErrorCode::Unknown, e.to_string());
        let listener = TcpListener::bind("127.0.0.1:0").await.map_err(unknown)?;
        let port = listener.local_addr().map_err(unknown)?.port();
        Ok(Self { listener, redirect_uri: format!("http://127.0.0.1:{port}") })
    }

    /// Chờ đến khi có yêu cầu mang đúng `state`; yêu cầu khác bị bỏ qua.
    pub async fn wait_for_code(&self, state: &str) -> Result<String> {
        loop {
            let Ok((mut stream, _)) = self.listener.accept().await else { continue };
            let target = timeout(READ_TIMEOUT, read_target(&mut stream)).await.ok().flatten();
            let outcome = target.as_deref().and_then(|t| parse_callback(t, state));
            let (status, message) = match &outcome {
                Some(Ok(_)) => ("200 OK", "Đăng nhập xong. Bạn có thể đóng tab này và quay lại Drive Manager."),
                Some(Err(_)) => ("200 OK", "Bạn chưa cấp quyền. Hãy đóng tab này và thử lại trong Drive Manager."),
                None => ("404 Not Found", "Không tìm thấy trang."),
            };
            let _ = timeout(READ_TIMEOUT, respond(&mut stream, status, message)).await;
            if let Some(outcome) = outcome {
                return outcome;
            }
        }
    }
}

async fn read_target(stream: &mut TcpStream) -> Option<String> {
    let mut data = Vec::new();
    let mut chunk = [0; 2048];
    while !data.windows(4).any(|w| w == b"\r\n\r\n") {
        let read = stream.read(&mut chunk).await.ok()?;
        if read == 0 || data.len() + read > MAX_REQUEST {
            return None;
        }
        data.extend_from_slice(&chunk[..read]);
    }
    let text = String::from_utf8(data).ok()?;
    let mut parts = text.lines().next()?.split(' ');
    (parts.next()? == "GET").then(|| parts.next().map(str::to_owned))?
}

async fn respond(stream: &mut TcpStream, status: &str, message: &str) -> std::io::Result<()> {
    let body = format!(
        "<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\"><title>Drive Manager</title>\
         <body style=\"font:16px system-ui;display:grid;place-items:center;height:90vh\"><p>{message}</p></body></html>"
    );
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
         Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    stream.write_all(response.as_bytes()).await?;
    stream.shutdown().await
}

fn parse_callback(target: &str, state: &str) -> Option<Result<String>> {
    let url = url::Url::parse(&format!("http://127.0.0.1{target}")).ok()?;
    let param = |name: &str| url.query_pairs().find(|(k, _)| k == name).map(|(_, v)| v.into_owned());
    if url.path() != "/" || param("state")? != state {
        return None;
    }
    match (param("code"), param("error")) {
        (Some(code), None) => Some(Ok(code)),
        (_, Some(error)) if error == "access_denied" => {
            Some(Err(AppError::new(ErrorCode::SignInCancelled, "người dùng từ chối cấp quyền")))
        }
        _ => Some(Err(AppError::new(ErrorCode::Unknown, "Google trả về lỗi đăng nhập"))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_accepts_matching_state() {
        assert_eq!(parse_callback("/?state=s&code=a%2Fb", "s"), Some(Ok("a/b".into())));
        assert_eq!(parse_callback("/?state=bad&code=x", "s"), None);
        assert_eq!(parse_callback("/favicon.ico", "s"), None);
        let denied = parse_callback("/?state=s&error=access_denied", "s").unwrap().unwrap_err();
        assert_eq!(denied.code, ErrorCode::SignInCancelled);
    }

    #[tokio::test]
    async fn ignores_forged_request_then_returns_code() {
        let server = Loopback::bind().await.unwrap();
        let address = server.redirect_uri.trim_start_matches("http://").to_owned();
        let browser = tokio::spawn(async move {
            for query in ["state=bad&code=evil", "state=good&code=ok"] {
                let mut stream = TcpStream::connect(&address).await.unwrap();
                stream.write_all(format!("GET /?{query} HTTP/1.1\r\n\r\n").as_bytes()).await.unwrap();
                let mut reply = String::new();
                stream.read_to_string(&mut reply).await.unwrap();
            }
        });
        assert_eq!(server.wait_for_code("good").await.unwrap(), "ok");
        browser.await.unwrap();
    }
}
