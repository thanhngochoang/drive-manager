use serde::{Deserialize, Deserializer, Serialize, Serializer};

pub const FOLDER_MIME: &str = "application/vnd.google-apps.folder";

/// Drive trả số int64 dưới dạng chuỗi JSON.
fn u64_text<'de, D: Deserializer<'de>>(d: D) -> Result<u64, D::Error> {
    Ok(opt_u64_text(d)?.unwrap_or(0))
}

fn to_text<S: Serializer>(value: &u64, s: S) -> Result<S::Ok, S::Error> {
    s.collect_str(value)
}

fn opt_u64_text<'de, D: Deserializer<'de>>(d: D) -> Result<Option<u64>, D::Error> {
    Option::<String>::deserialize(d)?
        .map(|text| text.parse().map_err(serde::de::Error::custom))
        .transpose()
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Capabilities {
    pub can_trash: bool,
    pub can_move_item_within_drive: bool,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DriveFile {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    pub parents: Vec<String>,
    #[serde(deserialize_with = "u64_text", serialize_with = "to_text")]
    pub size: u64,
    #[serde(deserialize_with = "u64_text", serialize_with = "to_text")]
    pub quota_bytes_used: u64,
    pub md5_checksum: Option<String>,
    pub modified_time: Option<String>,
    pub created_time: Option<String>,
    pub trashed: bool,
    pub explicitly_trashed: bool,
    pub shared: bool,
    pub web_view_link: Option<String>,
    /// Chỉ hỏi khi xem trước vì liên kết hết hạn sau vài giờ
    #[serde(skip_serializing)]
    pub thumbnail_link: Option<String>,
    /// Danh sách thay đổi gồm cả file người khác chia sẻ, nên phải phân biệt
    pub owned_by_me: bool,
    pub capabilities: Capabilities,
}

impl DriveFile {
    pub fn is_folder(&self) -> bool {
        self.mime_type == FOLDER_MIME
    }

    /// Khoá nhận diện nội dung; None khi không thể so trùng.
    pub fn content_key(&self) -> Option<(&str, u64)> {
        match &self.md5_checksum {
            Some(md5) if self.size > 0 => Some((md5, self.size)),
            _ => None,
        }
    }
}

/// Chỉ hỏi khi người dùng mở phần thông tin.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FileDetails {
    pub created_time: Option<String>,
    pub md5_checksum: Option<String>,
    pub description: Option<String>,
    pub last_modifying_user: Option<Editor>,
    pub image_media_metadata: MediaInfo,
    pub video_media_metadata: MediaInfo,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Editor {
    pub display_name: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MediaInfo {
    pub width: u64,
    pub height: u64,
    #[serde(deserialize_with = "u64_text")]
    pub duration_millis: u64,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FileList {
    pub next_page_token: Option<String>,
    pub files: Vec<DriveFile>,
}

/// Một trang thay đổi; trang cuối có `new_start_page_token` cho lần hỏi sau.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ChangeList {
    pub next_page_token: Option<String>,
    pub new_start_page_token: Option<String>,
    pub changes: Vec<Change>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Change {
    pub file_id: Option<String>,
    pub removed: bool,
    pub file: Option<DriveFile>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StartPageToken {
    pub start_page_token: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct About {
    pub user: AboutUser,
    pub storage_quota: StorageQuota,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AboutUser {
    pub display_name: String,
    pub email_address: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StorageQuota {
    #[serde(deserialize_with = "opt_u64_text")]
    pub limit: Option<u64>,
    #[serde(deserialize_with = "u64_text")]
    pub usage: u64,
    #[serde(deserialize_with = "u64_text")]
    pub usage_in_drive: u64,
    #[serde(deserialize_with = "u64_text")]
    pub usage_in_drive_trash: u64,
}
