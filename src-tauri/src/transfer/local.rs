//! Đọc cây thư mục trên máy trước khi tải lên.
use std::{
    fs, io,
    path::{Path, PathBuf},
};

use unicode_normalization::UnicodeNormalization;

const SYSTEM_FILES: [&str; 4] = [".DS_Store", "Thumbs.db", "desktop.ini", ".localized"];

pub enum Entry {
    /// Folder cha luôn đứng trước nội dung của nó
    Folder { path: PathBuf },
    File { path: PathBuf, size: u64 },
}

/// Tên để lưu trên Drive. macOS có thể tách dấu tiếng Việt, nên ghép lại cho thống nhất.
pub fn name(path: &Path) -> String {
    path.file_name().unwrap_or(path.as_os_str()).to_string_lossy().nfc().collect()
}

/// Bỏ qua liên kết tượng trưng để không đi vòng hoặc ra ngoài folder đã chọn.
pub fn walk(root: &Path) -> io::Result<Vec<Entry>> {
    let mut entries = Vec::new();
    let mut waiting = vec![root.to_owned()];
    while let Some(path) = waiting.pop() {
        let info = fs::symlink_metadata(&path)?;
        if info.is_dir() {
            let mut children = Vec::new();
            for child in fs::read_dir(&path)? {
                children.push(child?.path());
            }
            waiting.extend(children);
            entries.push(Entry::Folder { path });
        } else if info.is_file() && !SYSTEM_FILES.contains(&name(&path).as_str()) {
            entries.push(Entry::File { path, size: info.len() });
        }
    }
    Ok(entries)
}
