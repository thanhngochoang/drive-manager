//! Phát video: thẻ <video> hỏi từng đoạn qua giao thức riêng "media", Rust lấy đoạn đó từ Drive.
//! Token Google không ra khỏi Rust và video không bị ghi xuống ổ đĩa.
pub mod range;
pub mod stream;

use std::sync::Arc;

use tauri::{
    http::{header, Request, Response, StatusCode},
    Manager, Runtime, UriSchemeContext, UriSchemeResponder,
};

use crate::{error::ErrorCode, workspace::Workspace};

pub const SCHEME: &str = "media";

pub fn serve<R: Runtime>(context: UriSchemeContext<'_, R>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let Some(workspace) = context.app_handle().try_state::<Arc<Workspace>>() else {
        return responder.respond(range::failed(StatusCode::SERVICE_UNAVAILABLE));
    };
    let workspace = workspace.inner().clone();
    tauri::async_runtime::spawn(async move { responder.respond(answer(&workspace, &request).await) });
}

async fn answer(workspace: &Workspace, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let id = request.uri().path().trim_start_matches('/');
    let Ok((mime, size)) = workspace.video(id) else { return range::failed(StatusCode::NOT_FOUND) };
    let wanted = request.headers().get(header::RANGE).and_then(|value| value.to_str().ok());
    let Some((start, len)) = range::parse(wanted, size) else {
        return range::failed(StatusCode::RANGE_NOT_SATISFIABLE);
    };
    match workspace.video_part(id, start, len).await {
        Ok(bytes) => range::partial(&mime, start, size, bytes),
        Err(error) if error.code == ErrorCode::NotFound => range::failed(StatusCode::NOT_FOUND),
        Err(_) => range::failed(StatusCode::BAD_GATEWAY),
    }
}

#[cfg(test)]
mod tests {
    use wiremock::{matchers::*, Mock, ResponseTemplate};

    use super::*;
    use crate::{analysis::testing::*, drive::models::DriveFile, workspace::testing::scanned};

    fn ask(id: &str, range: &str) -> Request<Vec<u8>> {
        Request::builder().uri(format!("media://localhost/{id}")).header("range", range).body(vec![]).unwrap()
    }

    #[tokio::test]
    async fn serves_only_the_requested_part_of_videos() {
        let video = DriveFile { mime_type: "video/mp4".into(), ..file("v", "R", 100) };
        let (server, workspace, _dir) = scanned(vec![video, file("doc", "R", 100)]).await;
        Mock::given(path("/files/v")).and(query_param("alt", "media")).and(header("range", "bytes=0-"))
            .respond_with(ResponseTemplate::new(206).set_body_string("0123456789".repeat(10))).expect(1).mount(&server).await;
        let response = answer(&workspace, &ask("v", "bytes=10-13")).await;
        assert_eq!((response.status().as_u16(), response.body().as_slice()), (206, &b"0123"[..]));
        assert_eq!(response.headers()["content-range"], "bytes 10-13/100");
        assert_eq!(answer(&workspace, &ask("v", "bytes=100-")).await.status().as_u16(), 416);
        for id in ["doc", "nope", "R", "../v", ""] {
            assert_eq!(answer(&workspace, &ask(id, "bytes=0-1")).await.status().as_u16(), 404, "{id}");
        }
    }
}
