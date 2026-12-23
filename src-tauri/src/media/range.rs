//! Đọc header Range và tạo phản hồi 206 cho thẻ <video>. Không phụ thuộc phần còn lại của app.
use tauri::http::{header, Response, StatusCode};

/// Mỗi lần chỉ trả một đoạn vừa phải; trình phát tự hỏi tiếp đoạn sau.
const CHUNK: u64 = 2 << 20;

/// (vị trí, độ dài) cần đọc. None nếu yêu cầu nằm ngoài file.
pub fn parse(range: Option<&str>, size: u64) -> Option<(u64, u64)> {
    let spec = range.unwrap_or("bytes=0-").strip_prefix("bytes=")?;
    let (first, last) = spec.split(',').next()?.trim().split_once('-')?;
    let (start, end) = if first.is_empty() {
        // "bytes=-500" là 500 byte cuối
        (size.saturating_sub(last.parse().ok()?), size)
    } else {
        let end = if last.is_empty() { size } else { last.parse::<u64>().ok()?.saturating_add(1).min(size) };
        (first.parse().ok()?, end)
    };
    (start < end).then(|| (start, (end - start).min(CHUNK)))
}

pub fn partial(mime: &str, start: u64, size: u64, bytes: Vec<u8>) -> Response<Vec<u8>> {
    let end = start + (bytes.len() as u64).max(1) - 1;
    Response::builder()
        .status(StatusCode::PARTIAL_CONTENT)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, bytes.len())
        .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{size}"))
        .header(header::CACHE_CONTROL, "no-store")
        .body(bytes)
        .unwrap_or_default()
}

pub fn failed(status: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = status;
    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn answers_ranges_the_way_players_ask() {
        for (range, expected) in [
            (None, Some((0, 100))), (Some("bytes=0-1"), Some((0, 2))), (Some("bytes=40-"), Some((40, 60))),
            (Some("bytes=90-500"), Some((90, 10))), (Some("bytes=-10"), Some((90, 10))), (Some("bytes=-500"), Some((0, 100))),
            (Some("bytes=100-"), None), (Some("bytes=9-3"), None), (Some("bytes=a-b"), None), (Some("items=0-1"), None),
            (Some("bytes=0-18446744073709551615"), Some((0, 100))),
        ] {
            assert_eq!(parse(range, 100), expected, "{range:?}");
        }
        assert_eq!(parse(Some("bytes=5-"), 1 << 40), Some((5, CHUNK)));
        assert_eq!(parse(None, 0), None);
        let response = partial("video/mp4", 40, 100, vec![0; 20]);
        assert_eq!(response.headers()["content-range"], "bytes 40-59/100");
    }
}
