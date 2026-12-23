//! Tạo nội dung xem trước từ byte của file; không gọi mạng trực tiếp.
pub mod psd;

use base64::{engine::general_purpose::STANDARD, Engine};

use crate::{drive::models::DriveFile, dto::Preview};

pub const MAX_TEXT: u64 = 64 << 10;
pub const MAX_ORIGINAL_IMAGE: u64 = 15 << 20;

pub enum Kind {
    Text,
    /// Trình duyệt tự hiện được bản gốc
    WebImage,
    Photoshop,
    Video,
    Other,
}

pub fn kind(file: &DriveFile) -> Kind {
    let name = file.name.to_lowercase();
    match file.mime_type.as_str() {
        "application/json" | "application/xml" | "application/javascript" | "application/x-sh" => Kind::Text,
        mime if mime.starts_with("text/") => Kind::Text,
        "image/jpeg" | "image/png" | "image/gif" | "image/webp" | "image/bmp" | "image/svg+xml" => Kind::WebImage,
        mime if mime.starts_with("video/") => Kind::Video,
        mime if mime.contains("photoshop") => Kind::Photoshop,
        _ if name.ends_with(".psd") || name.ends_with(".psb") => Kind::Photoshop,
        _ => Kind::Other,
    }
}

pub fn image(mime: &str, bytes: &[u8]) -> Preview {
    Preview::Image { data_url: data_url(mime, bytes), low_res: false }
}

pub fn data_url(mime: &str, bytes: &[u8]) -> String {
    format!("data:{mime};base64,{}", STANDARD.encode(bytes))
}

pub fn text(bytes: &[u8], truncated: bool) -> Preview {
    let text = String::from_utf8_lossy(bytes);
    // Đoạn cắt có thể rơi vào giữa một ký tự nhiều byte
    let text = if truncated { text.trim_end_matches('\u{FFFD}') } else { &text };
    Preview::Text { text: text.trim_start_matches('\u{FEFF}').to_owned(), truncated }
}
