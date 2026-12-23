//! Cài đặt của app, lưu dạng JSON trên máy. Không có gì bí mật và không mất khi đăng xuất.
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde::{Deserialize, Serialize};

use crate::error::{AppError, ErrorCode, Result};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Values {
    download_folder: Option<PathBuf>,
}

pub struct Settings {
    file: PathBuf,
    default_folder: PathBuf,
    values: Mutex<Values>,
}

impl Settings {
    /// File thiếu hoặc hỏng thì dùng mặc định, để app vẫn mở được.
    pub fn load(file: PathBuf, default_folder: PathBuf) -> Self {
        let values = fs::read(&file).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
        Self { file, default_folder, values: Mutex::new(values) }
    }

    pub fn download_folder(&self) -> PathBuf {
        let values = self.values.lock().expect("settings lock");
        values.download_folder.clone().unwrap_or_else(|| self.default_folder.clone())
    }

    /// Không tự tạo lại folder đã mất: có thể ổ đĩa ngoài đang được rút ra.
    pub fn ready_download_folder(&self) -> Result<PathBuf> {
        let folder = self.download_folder();
        if folder.is_dir() {
            return Ok(folder);
        }
        Err(AppError::new(ErrorCode::DownloadFolderMissing, "không thấy thư mục tải về"))
    }

    pub fn set_download_folder(&self, folder: &Path) -> Result<()> {
        let mut values = self.values.lock().expect("settings lock");
        let next = Values { download_folder: Some(folder.to_owned()) };
        if let Some(parent) = self.file.parent() {
            fs::create_dir_all(parent)?;
        }
        let bytes = serde_json::to_vec_pretty(&next).map_err(std::io::Error::from)?;
        let partial = self.file.with_extension("part");
        fs::write(&partial, bytes)?;
        fs::rename(&partial, &self.file)?;
        *values = next;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_the_folder_and_reports_when_it_is_gone() {
        let dir = tempfile::tempdir().unwrap();
        let (file, picked) = (dir.path().join("app/settings.json"), dir.path().join("Ảnh"));
        fs::create_dir(&picked).unwrap();
        let open = || Settings::load(file.clone(), dir.path().to_owned());
        assert_eq!(open().ready_download_folder().unwrap(), dir.path());
        open().set_download_folder(&picked).unwrap();
        assert_eq!(open().ready_download_folder().unwrap(), picked);
        fs::remove_dir(&picked).unwrap();
        assert_eq!(open().ready_download_folder().unwrap_err().code, ErrorCode::DownloadFolderMissing);
        fs::write(&file, "hỏng").unwrap();
        assert_eq!(open().download_folder(), dir.path());
    }
}
