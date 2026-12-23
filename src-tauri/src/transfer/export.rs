//! File Google không có bản gốc để tải, nên xuất sang định dạng Office quen thuộc.
const GOOGLE_PREFIX: &str = "application/vnd.google-apps.";

#[derive(Debug, PartialEq)]
pub enum Source {
    Original,
    Export { mime: &'static str, extension: &'static str },
    /// Biểu mẫu, lối tắt, bản đồ...
    Unsupported,
}

pub fn source(mime: &str) -> Source {
    let Some(kind) = mime.strip_prefix(GOOGLE_PREFIX) else { return Source::Original };
    let (mime, extension) = match kind {
        "document" => ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"),
        "spreadsheet" => ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"),
        "presentation" => ("application/vnd.openxmlformats-officedocument.presentationml.presentation", "pptx"),
        "drawing" => ("image/png", "png"),
        _ => return Source::Unsupported,
    };
    Source::Export { mime, extension }
}
