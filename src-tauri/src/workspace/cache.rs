//! Lưu kết quả quét (đã mã hoá) để lần mở sau có dữ liệu ngay.
use std::borrow::Cow;

use serde::{Deserialize, Serialize};

use super::{ScanData, Workspace};
use crate::{analysis::index::Index, drive::models::DriveFile, dto::Quota};

/// Tăng khi đổi các trường cần hỏi Google, để bản lưu cũ bị bỏ qua.
const VERSION: u32 = 1;

#[derive(Serialize, Deserialize)]
struct Saved<'a> {
    version: u32,
    root_id: Cow<'a, str>,
    change_token: Cow<'a, str>,
    quota: Quota,
    #[serde(default)]
    updated_at: Option<i64>,
    files: Vec<Cow<'a, DriveFile>>,
}

impl Workspace {
    /// Nạp bản lưu nếu chưa có dữ liệu. Bản lưu chỉ để nhanh hơn, nên hỏng thì coi như chưa có.
    pub async fn load_cache(&self) {
        if self.client().is_err() || self.read(|_| Ok(())).is_ok() {
            return;
        }
        let _busy = self.busy.lock().await;
        if self.read(|_| Ok(())).is_ok() {
            return;
        }
        let data = tokio::task::block_in_place(|| {
            let bytes = self.store.load_scan().ok()??;
            let saved: Saved = serde_json::from_slice(&bytes).ok().filter(|saved: &Saved| saved.version == VERSION)?;
            Some(ScanData {
                index: Index::new(saved.root_id.into_owned(), saved.files.into_iter().map(Cow::into_owned).collect()),
                quota: saved.quota,
                change_token: saved.change_token.into_owned(),
                updated_at: saved.updated_at,
            })
        });
        if data.is_some() {
            self.set_data(data);
        }
    }

    pub(super) async fn save_cache(&self) {
        tokio::task::block_in_place(|| {
            let bytes = self.read(|data| {
                Ok(serde_json::to_vec(&Saved {
                    version: VERSION,
                    root_id: data.index.root_id().into(),
                    change_token: data.change_token.as_str().into(),
                    quota: data.quota.clone(),
                    updated_at: data.updated_at,
                    files: data.index.files().map(Cow::Borrowed).collect(),
                }))
            });
            if let Ok(Ok(bytes)) = bytes {
                // Không lưu được thì lần sau quét lại từ đầu, không ảnh hưởng dữ liệu
                let _ = self.store.save_scan(&bytes);
            }
        });
    }
}
