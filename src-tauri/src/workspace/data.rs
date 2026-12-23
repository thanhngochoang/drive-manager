use crate::{
    analysis::{duplicates, files::LARGE_FILE_BYTES, index::Index},
    drive::models::DriveFile,
    dto::{Overview, Quota},
};

/// Kết quả quét đang dùng; bản lưu trên máy do `cache` lo.
pub struct ScanData {
    pub index: Index,
    pub quota: Quota,
    /// Mốc của Drive để lần sau chỉ hỏi phần thay đổi
    pub change_token: String,
    /// Lần gần nhất hỏi Drive thành công (mili giây Unix); None với bản lưu từ phiên bản cũ
    pub updated_at: Option<i64>,
}

impl ScanData {
    pub fn overview(&self) -> Overview {
        let mut overview = Overview {
            quota: self.quota.clone(),
            updated_at: self.updated_at,
            file_count: 0,
            folder_count: 0,
            files_size: 0,
            duplicate_groups: 0,
            duplicate_reclaimable: 0,
            trash_count: self.index.trash_roots().count(),
            large_file_count: 0,
            large_file_size: 0,
        };
        for file in self.index.live() {
            if file.is_folder() {
                overview.folder_count += 1;
                continue;
            }
            overview.file_count += 1;
            overview.files_size += file.quota_bytes_used;
            if file.quota_bytes_used >= LARGE_FILE_BYTES {
                overview.large_file_count += 1;
                overview.large_file_size += file.quota_bytes_used;
            }
        }
        let duplicates = duplicates::list(&self.index, 0, 0);
        overview.duplicate_groups = duplicates.total_groups;
        overview.duplicate_reclaimable = duplicates.reclaimable;
        overview
    }

    pub fn uploaded(&mut self, files: Vec<DriveFile>) {
        for file in &files {
            // File được thay nội dung thì chỉ tính phần chênh lệch
            let before = self.index.get(&file.id).map_or(0, |old| old.quota_bytes_used);
            for total in [&mut self.quota.usage, &mut self.quota.drive_usage] {
                *total = (*total + file.quota_bytes_used).saturating_sub(before);
            }
        }
        self.index.update(files);
    }

    pub fn trashed(&mut self, ids: &[String]) {
        self.quota.trash_usage += self.index.mark_trashed(ids);
    }

    pub fn restored(&mut self, ids: &[String]) {
        self.quota.trash_usage = self.quota.trash_usage.saturating_sub(self.index.mark_restored(ids));
    }

    /// Google cần thời gian cập nhật hạn mức, nên trừ ngay trên máy.
    pub fn trash_emptied(&mut self) {
        let freed = std::mem::take(&mut self.quota.trash_usage);
        self.quota.usage = self.quota.usage.saturating_sub(freed);
        self.quota.drive_usage = self.quota.drive_usage.saturating_sub(freed);
        self.index.clear_trash();
    }
}
