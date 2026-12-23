//! Dữ liệu mẫu dùng chung cho test.
use super::index::Index;
use crate::drive::models::{Capabilities, DriveFile, FOLDER_MIME};

pub fn file(id: &str, parent: &str, size: u64) -> DriveFile {
    DriveFile {
        id: id.into(),
        name: id.into(),
        mime_type: "application/octet-stream".into(),
        parents: vec![parent.into()],
        size,
        quota_bytes_used: size,
        capabilities: Capabilities { can_trash: true, can_move_item_within_drive: true },
        ..Default::default()
    }
}

pub fn folder(id: &str, parent: &str) -> DriveFile {
    DriveFile { mime_type: FOLDER_MIME.into(), ..file(id, parent, 0) }
}

pub fn copy(id: &str, md5: &str, size: u64, modified: &str) -> DriveFile {
    DriveFile {
        md5_checksum: Some(md5.into()),
        modified_time: Some(modified.into()),
        ..file(id, "R", size)
    }
}

pub fn index(files: Vec<DriveFile>) -> Index {
    Index::new("R".into(), files)
}
