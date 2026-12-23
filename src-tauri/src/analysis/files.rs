//! Tìm, lọc và sắp xếp file.
use std::cmp::Ordering;

use unicode_normalization::{char::is_combining_mark, UnicodeNormalization};

use super::index::Index;
use crate::{
    drive::models::DriveFile,
    dto::{DriveItem, FileCategory, FileQuery, Page, SortKey},
};

pub const LARGE_FILE_BYTES: u64 = 100 * 1024 * 1024;
const ARCHIVES: [&str; 9] = ["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "iso", "dmg"];
const DOCUMENTS: [&str; 11] =
    ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv", "epub", "rtf"];

pub fn list(index: &Index, query: &FileQuery) -> Page<DriveItem> {
    let needle = fold(query.search.trim());
    let mut found: Vec<&DriveFile> = index
        .live()
        .filter(|f| !f.is_folder() && f.quota_bytes_used >= query.min_size)
        .filter(|f| query.category == FileCategory::All || categorize(f) == query.category)
        .filter(|f| needle.is_empty() || fold(&f.name).contains(&needle))
        .collect();
    match query.sort_by {
        SortKey::Size => sort(&mut found, query.descending, |a, b| a.quota_bytes_used.cmp(&b.quota_bytes_used)),
        SortKey::ModifiedTime => sort(&mut found, query.descending, |a, b| a.modified_time.cmp(&b.modified_time)),
        SortKey::Name => {
            let mut keyed: Vec<_> = found.into_iter().map(|f| (name_key(&f.name), f)).collect();
            sort(&mut keyed, query.descending, |a, b| a.0.cmp(&b.0).then_with(|| a.1.id.cmp(&b.1.id)));
            found = keyed.into_iter().map(|(_, f)| f).collect();
        }
    }
    page(index, &found, query.offset, query.limit)
}

pub fn list_trash(index: &Index, offset: usize, limit: usize) -> Page<DriveItem> {
    let mut found: Vec<&DriveFile> = index.trash_roots().collect();
    heaviest_first(index, &mut found);
    page(index, &found, offset, limit)
}

/// Nặng nhất trước, dùng tổng dung lượng với folder; thứ tự ổn định giữa các trang.
pub fn heaviest_first(index: &Index, files: &mut [&DriveFile]) {
    files.sort_by(|a, b| {
        index.totals(&b.id).size.cmp(&index.totals(&a.id).size).then_with(|| a.name.cmp(&b.name)).then_with(|| a.id.cmp(&b.id))
    });
}

pub fn page(index: &Index, files: &[&DriveFile], offset: usize, limit: usize) -> Page<DriveItem> {
    Page {
        items: files.iter().skip(offset).take(limit).map(|f| index.item(f)).collect(),
        total: files.len(),
        total_size: files.iter().map(|f| index.totals(&f.id).size).sum(),
    }
}

fn sort<T: HasId>(items: &mut [T], descending: bool, by: impl Fn(&T, &T) -> Ordering) {
    items.sort_by(|a, b| {
        let order = if descending { by(b, a) } else { by(a, b) };
        order.then_with(|| a.id().cmp(b.id()))
    });
}

trait HasId {
    fn id(&self) -> &str;
}
impl HasId for &DriveFile {
    fn id(&self) -> &str {
        &self.id
    }
}
impl HasId for (String, &DriveFile) {
    fn id(&self) -> &str {
        &self.1.id
    }
}

/// Khoá xếp theo tên: bỏ dấu, chữ hoa, và so số theo giá trị để "ảnh 2" đứng trước "ảnh 10".
pub fn name_key(name: &str) -> String {
    const WIDTH: usize = 20;
    let folded = fold(name);
    let mut key = String::with_capacity(folded.len() + WIDTH);
    let mut rest = folded.as_str();
    while let Some(start) = rest.find(|c: char| c.is_ascii_digit()) {
        let (text, tail) = rest.split_at(start);
        let (digits, after) = tail.split_at(tail.find(|c: char| !c.is_ascii_digit()).unwrap_or(tail.len()));
        key.push_str(text);
        key.push_str(&format!("{:0>WIDTH$}", digits.trim_start_matches('0')));
        rest = after;
    }
    key + rest
}

/// Bỏ dấu và chữ hoa để gõ "dam cuoi" vẫn tìm thấy "Đám cưới".
pub fn fold(text: &str) -> String {
    text.nfd()
        .filter(|c| !is_combining_mark(*c))
        .flat_map(char::to_lowercase)
        .map(|c| if c == 'đ' { 'd' } else { c })
        .collect()
}

fn categorize(file: &DriveFile) -> FileCategory {
    let mime = file.mime_type.as_str();
    let ext = file.name.rsplit_once('.').map(|(_, e)| e.to_lowercase()).unwrap_or_default();
    match mime.split('/').next() {
        Some("video") => FileCategory::Video,
        Some("image") => FileCategory::Image,
        Some("audio") => FileCategory::Audio,
        _ if ARCHIVES.contains(&ext.as_str()) || mime.contains("zip") => FileCategory::Archive,
        Some("text") => FileCategory::Document,
        _ if DOCUMENTS.contains(&ext.as_str())
            || mime == "application/pdf"
            || ["document", "spreadsheet", "presentation"].iter().any(|k| mime.ends_with(k)) =>
        {
            FileCategory::Document
        }
        _ => FileCategory::Other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::testing::*;

    fn query() -> FileQuery {
        FileQuery {
            search: String::new(),
            category: FileCategory::All,
            min_size: 0,
            sort_by: SortKey::Size,
            descending: true,
            offset: 0,
            limit: 10,
        }
    }

    fn named(id: &str, name: &str, mime: &str, size: u64) -> DriveFile {
        DriveFile { name: name.into(), mime_type: mime.into(), ..file(id, "R", size) }
    }

    fn ids(page: &Page<DriveItem>) -> Vec<&str> {
        page.items.iter().map(|i| i.id.as_str()).collect()
    }

    #[test]
    fn names_compare_numbers_by_value() {
        let mut names = ["ảnh 10", "2023-10-01", "Ảnh 2", "2023-09-31", "2023-9-4", "anh 002b"];
        names.sort_by_key(|name| name_key(name));
        assert_eq!(names, ["2023-9-4", "2023-09-31", "2023-10-01", "Ảnh 2", "anh 002b", "ảnh 10"]);
    }

    #[test]
    fn sorts_filters_and_pages() {
        let mut gone = file("gone", "R", 99);
        gone.trashed = true;
        let index = index(vec![file("a", "R", 1), file("b", "R", 30), file("c", "R", 20), folder("d", "R"), gone]);
        let result = list(&index, &FileQuery { min_size: 5, limit: 1, ..query() });
        assert_eq!(ids(&result), ["b"]);
        assert_eq!((result.total, result.total_size), (2, 50));
        let ascending = list(&index, &FileQuery { descending: false, ..query() });
        assert_eq!(ids(&ascending), ["a", "c", "b"]);
    }

    #[test]
    fn search_ignores_vietnamese_marks() {
        let decomposed: String = "Đám cưới.mp4".nfd().collect();
        let index = index(vec![named("a", &decomposed, "video/mp4", 1), named("b", "khác.txt", "text/plain", 1)]);
        assert_eq!(ids(&list(&index, &FileQuery { search: "DAM CUOI".into(), ..query() })), ["a"]);
        assert_eq!(ids(&list(&index, &FileQuery { search: "đám".into(), ..query() })), ["a"]);
    }

    #[test]
    fn categorizes_by_mime_then_extension() {
        let cases = [
            ("a.mp4", "video/mp4", FileCategory::Video),
            ("a.rar", "application/octet-stream", FileCategory::Archive),
            ("Báo cáo", "application/vnd.google-apps.document", FileCategory::Document),
            ("a.bin", "application/octet-stream", FileCategory::Other),
        ];
        for (name, mime, expected) in cases {
            assert_eq!(categorize(&named("x", name, mime, 1)), expected, "{name}");
        }
    }
}
