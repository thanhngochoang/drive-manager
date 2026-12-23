//! Tên an toàn cho cả macOS lẫn Windows, và không bao giờ ghi đè file có sẵn.
use std::{
    fs::{self, OpenOptions},
    io,
    path::{Path, PathBuf},
};

const MAX_BYTES: usize = 180;
const MAX_COPIES: u32 = 10_000;

/// Tên trên Drive có thể chứa bất kỳ ký tự nào, kể cả "../".
pub fn safe(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| if c.is_control() || r#"/\:*?"<>|"#.contains(c) { '_' } else { c })
        .collect();
    let cleaned = cleaned.trim().trim_end_matches(['.', ' ']);
    let (stem, extension) = split(cleaned);
    let device = stem.split('.').next().unwrap_or_default().to_uppercase();
    let reserved = matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (device.len() == 4 && (device.starts_with("COM") || device.starts_with("LPT")));
    let stem = shorten(stem, MAX_BYTES);
    match (cleaned.is_empty(), reserved) {
        (true, _) => "file".into(),
        (_, true) => format!("_{stem}{extension}"),
        _ => format!("{stem}{extension}"),
    }
}

/// Tách phần mở rộng, gồm cả dấu chấm. Phần quá dài thì không phải phần mở rộng.
fn split(name: &str) -> (&str, &str) {
    match name.rfind('.') {
        Some(at) if at > 0 && name.len() - at <= 20 => name.split_at(at),
        _ => (name, ""),
    }
}

fn shorten(text: &str, max: usize) -> &str {
    let mut end = text.len().min(max);
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    &text[..end]
}

fn first_free<T>(folder: &Path, name: &str, create: impl Fn(&Path) -> io::Result<T>) -> io::Result<PathBuf> {
    let name = safe(name);
    let (stem, extension) = split(&name);
    for copy in 0..MAX_COPIES {
        let path = match copy {
            0 => folder.join(&name),
            _ => folder.join(format!("{stem} ({copy}){extension}")),
        };
        match create(&path) {
            Ok(_) => return Ok(path),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

pub fn create_folder(parent: &Path, name: &str) -> io::Result<PathBuf> {
    first_free(parent, name, |path| fs::create_dir(path))
}

/// Giữ chỗ tên file và ghi vào bản tạm. Chưa gọi `finish` thì cả hai được dọn khi huỷ hoặc lỗi.
pub struct NewFile {
    path: PathBuf,
    partial: PathBuf,
    finished: bool,
}

impl NewFile {
    pub fn reserve(folder: &Path, name: &str) -> io::Result<Self> {
        let path = first_free(folder, name, |path| OpenOptions::new().write(true).create_new(true).open(path))?;
        let mut partial = path.clone().into_os_string();
        partial.push(".part");
        Ok(Self { path, partial: partial.into(), finished: false })
    }

    pub fn partial(&self) -> &Path {
        &self.partial
    }

    pub fn finish(mut self) -> io::Result<PathBuf> {
        fs::rename(&self.partial, &self.path)?;
        self.finished = true;
        Ok(self.path.clone())
    }
}

impl Drop for NewFile {
    fn drop(&mut self) {
        if !self.finished {
            let _ = fs::remove_file(&self.partial);
            let _ = fs::remove_file(&self.path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_cannot_escape_the_folder() {
        for (name, expected) in [
            ("../../etc/passwd", ".._.._etc_passwd"), ("..", "file"), ("", "file"), ("a/b\\c:d", "a_b_c_d"),
            ("báo cáo.pdf ", "báo cáo.pdf"), ("con.txt", "_con.txt"), ("Kế hoạch 2.0", "Kế hoạch 2.0"), ("a\n?", "a__"),
        ] {
            assert_eq!(safe(name), expected, "{name}");
        }
        let long = safe(&format!("{}.psd", "ệ".repeat(300)));
        assert!(long.len() < 200 && long.ends_with("ệ.psd"));
    }

    #[test]
    fn existing_files_are_kept_and_unfinished_ones_are_removed() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.txt"), "mine").unwrap();
        let file = NewFile::reserve(dir.path(), "a.txt").unwrap();
        fs::write(file.partial(), "new").unwrap();
        assert_eq!(file.finish().unwrap(), dir.path().join("a (1).txt"));
        let file = NewFile::reserve(dir.path(), "a.txt").unwrap();
        fs::write(file.partial(), "half").unwrap();
        drop(file);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
        assert_eq!(fs::read_to_string(dir.path().join("a.txt")).unwrap(), "mine");
    }
}
