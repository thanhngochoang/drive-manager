//! Gộp mục tải lên vào các folder và file trùng tên đã có trên Drive.
use std::{
    collections::HashMap,
    fs, io,
    path::Path,
    sync::{Arc, Mutex},
    time::Duration,
};

use md5::{Digest, Md5};
use time::{format_description::well_known::Rfc3339, OffsetDateTime};
use tokio::sync::Mutex as AsyncMutex;
use unicode_normalization::UnicodeNormalization;

use crate::{
    drive::{client::DriveClient, models::DriveFile, transfer::NewUpload},
    dto::ConflictPolicy,
    error::{AppError, ErrorCode, Result},
};

/// Ổ đĩa và Drive làm tròn giờ sửa khác nhau, nên lệch chừng này vẫn coi là cùng lúc.
const SAME_TIME: Duration = Duration::from_secs(2);

/// Các mục cùng một tên trong một folder. Giữ khoá suốt lúc tải, để hai file trùng tên không cùng được tạo mới.
type Slot = Arc<AsyncMutex<Vec<DriveFile>>>;
type Listing = HashMap<String, Slot>;

/// Nội dung các folder đích, đọc một lần cho cả đợt tải và dùng chung giữa các việc đang chạy.
#[derive(Default)]
pub struct Targets(Mutex<HashMap<String, Arc<AsyncMutex<Option<Listing>>>>>);

pub enum Merged {
    Created(DriveFile),
    Replaced(DriveFile),
    /// Trên Drive đã có file giống hệt
    Unchanged,
    /// Khác nội dung nhưng bản trên Drive mới hơn, nên không tải lên
    Outdated,
}

impl Targets {
    /// Đợt tải mới phải đọc lại, vì Drive có thể đã đổi từ đợt trước.
    pub fn forget(&self) {
        self.0.lock().expect("targets lock").clear();
    }

    /// Dùng lại folder cùng tên, hoặc tạo mới nếu chưa có. Kèm theo true nếu vừa tạo.
    pub async fn folder(&self, client: &DriveClient, name: &str, parent: &str) -> Result<(DriveFile, bool)> {
        let slot = self.slot(client, parent, name).await?;
        let mut same_name = slot.lock().await;
        // Có sẵn nhiều folder cùng tên thì chọn cái tạo trước, để lần nào cũng gộp vào một chỗ
        let existing = same_name.iter().filter(|f| f.is_folder()).min_by(|a, b| (&a.created_time, &a.id).cmp(&(&b.created_time, &b.id)));
        if let Some(folder) = existing {
            return Ok((folder.clone(), false));
        }
        let folder = client.create_folder(name, parent).await?;
        // Folder vừa tạo chắc chắn trống, không cần hỏi Drive
        *self.listing(&folder.id).lock().await = Some(Listing::default());
        same_name.push(folder.clone());
        Ok((folder, true))
    }

    pub async fn file(
        &self,
        client: &DriveClient,
        (path, name, parent): (&Path, &str, &str),
        policy: ConflictPolicy,
        progress: impl Fn(u64) + Send + Sync,
    ) -> Result<Merged> {
        let slot = self.slot(client, parent, name).await?;
        let mut same_name = slot.lock().await;
        let info = fs::metadata(path)?;
        let modified = info.modified().ok().map(OffsetDateTime::from);
        // Google Docs, lối tắt… không có MD5 và không thay nội dung được
        let files: Vec<&DriveFile> = same_name.iter().filter(|f| f.md5_checksum.is_some()).collect();
        if files.iter().any(|f| f.size == info.len()) {
            let md5 = checksum(path).await?;
            if files.iter().any(|f| f.size == info.len() && f.md5_checksum.as_ref() == Some(&md5)) {
                return Ok(Merged::Unchanged);
            }
        }
        let latest = files.into_iter().max_by(|a, b| a.modified_time.cmp(&b.modified_time));
        let replaces = match (policy, latest) {
            (ConflictPolicy::KeepBoth, _) | (_, None) => None,
            (ConflictPolicy::KeepNewer, Some(existing)) => {
                let on_drive = existing.modified_time.as_deref().and_then(|time| OffsetDateTime::parse(time, &Rfc3339).ok());
                // Không biết bản nào mới hơn thì không được ghi đè
                if !matches!((modified, on_drive), (Some(local), Some(drive)) if local > drive + SAME_TIME) {
                    return Ok(Merged::Outdated);
                }
                Some(existing.id.clone())
            }
        };
        let new = NewUpload {
            path, name: name.into(), parent, replaces: replaces.as_deref(),
            modified_time: modified.and_then(|time| time.format(&Rfc3339).ok()),
        };
        let file = client.upload(new, progress).await?;
        same_name.retain(|f| f.id != file.id);
        same_name.push(file.clone());
        Ok(if replaces.is_some() { Merged::Replaced(file) } else { Merged::Created(file) })
    }

    fn listing(&self, folder: &str) -> Arc<AsyncMutex<Option<Listing>>> {
        self.0.lock().expect("targets lock").entry(folder.to_owned()).or_default().clone()
    }

    async fn slot(&self, client: &DriveClient, folder: &str, name: &str) -> Result<Slot> {
        let listing = self.listing(folder);
        let mut listing = listing.lock().await;
        if listing.is_none() {
            *listing = Some(read(client, folder).await?);
        }
        Ok(listing.get_or_insert_default().entry(name.to_owned()).or_default().clone())
    }
}

/// Chỉ xét mục của người dùng, để không bao giờ thay file của người khác.
async fn read(client: &DriveClient, folder: &str) -> Result<Listing> {
    let mut found: HashMap<String, Vec<DriveFile>> = HashMap::new();
    let mut token = None;
    loop {
        let page = client.list_owned(&format!(" and trashed=false and '{folder}' in parents"), token.as_deref()).await?;
        for file in page.files {
            found.entry(file.name.nfc().collect()).or_default().push(file);
        }
        token = page.next_page_token;
        if token.is_none() {
            return Ok(found.into_iter().map(|(name, files)| (name, Arc::new(AsyncMutex::new(files)))).collect());
        }
    }
}

async fn checksum(path: &Path) -> Result<String> {
    let path = path.to_owned();
    let read = move || -> io::Result<String> {
        let mut hasher = Md5::new();
        let mut file = fs::File::open(path)?;
        let mut buffer = vec![0; 1 << 20];
        loop {
            match io::Read::read(&mut file, &mut buffer)? {
                0 => return Ok(hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect()),
                len => hasher.update(&buffer[..len]),
            }
        }
    };
    let done = tokio::task::spawn_blocking(read).await;
    Ok(done.map_err(|_| AppError::new(ErrorCode::LocalFile, "không đọc được file"))??)
}
