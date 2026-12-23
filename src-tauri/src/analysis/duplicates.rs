//! File trùng: cùng nội dung (MD5) và cùng kích thước, không xét tên.
use std::{cmp::Reverse, collections::HashMap};

use unicode_normalization::UnicodeNormalization;

use super::index::Index;
use crate::{
    drive::models::DriveFile,
    dto::{DuplicateGroup, DuplicatePage},
};

struct Group<'a> {
    key: String,
    files: Vec<&'a DriveFile>,
}

impl Group<'_> {
    fn reclaimable(&self) -> u64 {
        self.files.iter().skip(1).map(|f| f.quota_bytes_used).sum()
    }
}

pub fn list(index: &Index, offset: usize, limit: usize) -> DuplicatePage {
    let groups = find(index);
    DuplicatePage {
        total_groups: groups.len(),
        reclaimable: groups.iter().map(Group::reclaimable).sum(),
        groups: groups
            .iter()
            .skip(offset)
            .take(limit)
            .map(|g| DuplicateGroup {
                key: g.key.clone(),
                size: g.files.iter().map(|f| f.quota_bytes_used).max().unwrap_or(0),
                files: g.files.iter().map(|f| index.item(f)).collect(),
            })
            .collect(),
    }
}

/// Nhóm giải phóng được nhiều nhất đứng trước; trong nhóm, bản nên giữ đứng đầu:
/// tên ngắn nhất (bản sao thường có thêm đuôi như "-001", " (1)"), bằng nhau thì lấy bản mới nhất.
fn find(index: &Index) -> Vec<Group<'_>> {
    let mut by_content: HashMap<_, Vec<&DriveFile>> = HashMap::new();
    for file in index.live().filter(|f| !f.is_folder()) {
        if let Some(key) = file.content_key() {
            by_content.entry(key).or_default().push(file);
        }
    }
    let mut groups: Vec<_> = by_content
        .into_iter()
        .filter(|(_, files)| files.len() > 1)
        .map(|((md5, size), mut files)| {
            files.sort_by_cached_key(|f| (name_length(&f.name), Reverse((&f.modified_time, &f.created_time, &f.id))));
            Group { key: format!("{md5}-{size}"), files }
        })
        .collect();
    groups.sort_by(|a, b| b.reclaimable().cmp(&a.reclaimable()).then_with(|| a.key.cmp(&b.key)));
    groups
}

/// Đếm theo chữ người dùng thấy: "ả" là một chữ dù máy lưu thành nhiều ký tự.
fn name_length(name: &str) -> usize {
    name.trim().nfc().count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::testing::*;

    #[test]
    fn shortest_name_is_kept_even_when_older() {
        let named = |id: &str, name: &str, modified: &str| DriveFile { name: name.into(), ..copy(id, "m", 10, modified) };
        let index = index(vec![
            named("copy", "Ảnh-001.jpg", "2024"),
            named("original", "Ảnh.jpg", "2020"),
            // Cùng tên nhưng dấu được lưu tách rời, như file tải lên từ macOS
            named("same", "A\u{309}nh.jpg", "2022"),
            named("numbered", "Ảnh (1).jpg", "2025"),
        ]);
        let page = list(&index, 0, 10);
        let ids: Vec<_> = page.groups[0].files.iter().map(|f| f.id.as_str()).collect();
        assert_eq!(ids, ["same", "original", "numbered", "copy"]);
    }

    #[test]
    fn newest_breaks_ties_between_names_of_equal_length() {
        let index = index(vec![
            copy("old", "m", 10, "2022-01-01T00:00:00.000Z"),
            copy("new", "m", 10, "2024-01-01T00:00:00.000Z"),
            copy("mid", "m", 10, "2023-01-01T00:00:00.000Z"),
            copy("alone", "z", 10, "2023-01-01T00:00:00.000Z"),
        ]);
        let page = list(&index, 0, 10);
        assert_eq!((page.total_groups, page.reclaimable), (1, 20));
        let ids: Vec<_> = page.groups[0].files.iter().map(|f| f.id.as_str()).collect();
        assert_eq!(ids, ["new", "mid", "old"]);
    }

    #[test]
    fn created_time_breaks_ties() {
        let mut early = copy("z", "m", 1, "2024");
        early.created_time = Some("2020".into());
        let mut late = copy("a", "m", 1, "2024");
        late.created_time = Some("2021".into());
        let index = index(vec![early, late]);
        assert_eq!(list(&index, 0, 1).groups[0].files[0].id, "a");
    }

    #[test]
    fn skips_empty_trashed_and_files_without_checksum() {
        let mut trashed = copy("t", "m", 5, "2024");
        trashed.trashed = true;
        let index = index(vec![
            copy("e1", "e", 0, "2024"),
            copy("e2", "e", 0, "2024"),
            copy("live", "m", 5, "2024"),
            trashed,
            file("doc1", "R", 5),
            file("doc2", "R", 5),
        ]);
        assert_eq!(list(&index, 0, 10).total_groups, 0);
    }
}
