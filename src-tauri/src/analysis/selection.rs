//! Kiểm tra lựa chọn xoá trước khi gửi lên Drive.
use std::collections::HashSet;

use super::index::Index;
use crate::{
    drive::models::DriveFile,
    dto::{DuplicateSelection, TrashPreview},
    error::{AppError, ErrorCode, Result},
};

/// Bỏ id lặp và các mục nằm trong folder cũng được chọn.
pub fn to_trash(index: &Index, ids: &[String]) -> Result<Vec<String>> {
    outermost(index, ids, |file| file.capabilities.can_trash)
}

/// Các mục cần chuyển vào `target`, đã bỏ mục vốn nằm sẵn ở đó.
pub fn to_move(index: &Index, ids: &[String], target: &str) -> Result<Vec<String>> {
    let invalid_move = |detail| AppError::new(ErrorCode::InvalidMove, detail);
    let real = index.destination(target).ok_or_else(|| invalid_move("nơi chuyển đến không phải folder"))?;
    let mut items = outermost(index, ids, |file| index.can_move(file))?;
    let inside: Vec<_> = index.get(target).map(|folder| index.path(folder)).unwrap_or_default();
    if items.iter().any(|id| id == target || inside.iter().any(|p| p.id == *id)) {
        return Err(invalid_move("không thể chuyển folder vào chính nó"));
    }
    items.retain(|id| index.get(id).and_then(|f| f.parents.first()).map(String::as_str) != Some(real));
    Ok(items)
}

/// Các mục cần tải xuống, bỏ mục nằm trong folder cũng được chọn.
pub fn to_download(index: &Index, ids: &[String]) -> Result<Vec<String>> {
    outermost(index, ids, |_| true)
}

fn outermost(index: &Index, ids: &[String], allowed: impl Fn(&DriveFile) -> bool) -> Result<Vec<String>> {
    let chosen: HashSet<&str> = ids.iter().map(String::as_str).collect();
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for id in ids {
        let file = index.get(id).filter(|f| !f.trashed).ok_or_else(|| invalid("mục không còn trong kết quả quét"))?;
        if !allowed(file) {
            return Err(AppError::new(ErrorCode::PermissionDenied, "mục không cho phép thao tác này"));
        }
        let covered = index.path(file).iter().any(|p| chosen.contains(p.id.as_str()));
        if !covered && seen.insert(id) {
            result.push(id.clone());
        }
    }
    Ok(result)
}

pub fn preview(index: &Index, ids: &[String]) -> Result<TrashPreview> {
    let items: Vec<_> = to_trash(index, ids)?.iter().filter_map(|id| index.get(id)).map(|f| index.item(f)).collect();
    Ok(TrashPreview {
        total_size: items.iter().map(|i| i.size).sum(),
        shared_count: items.iter().filter(|i| i.shared).count(),
        folder_count: items.iter().filter(|i| i.is_folder).count(),
        items,
    })
}

/// Bảo đảm mỗi nhóm trùng luôn còn ít nhất một bản được giữ.
pub fn check_duplicates(index: &Index, selections: &[DuplicateSelection]) -> Result<()> {
    let keeps: HashSet<&str> = selections.iter().map(|s| s.keep_id.as_str()).collect();
    let mut trashing = HashSet::new();
    for selection in selections {
        let content = |id: &str| index.get(id).filter(|f| !f.trashed).and_then(|f| f.content_key());
        let kept = content(&selection.keep_id).ok_or_else(|| invalid("không tìm thấy bản giữ lại"))?;
        for id in &selection.trash_ids {
            if keeps.contains(id.as_str()) || !trashing.insert(id) || content(id) != Some(kept) {
                return Err(invalid("nhóm file trùng không hợp lệ"));
            }
        }
    }
    Ok(())
}

fn invalid(detail: &str) -> AppError {
    AppError::new(ErrorCode::InvalidSelection, detail)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::testing::*;

    fn select(keep: &str, trash: &[&str]) -> DuplicateSelection {
        DuplicateSelection { keep_id: keep.into(), trash_ids: trash.iter().map(|s| s.to_string()).collect() }
    }

    #[test]
    fn nested_items_are_not_counted_twice() {
        let index = index(vec![folder("d", "R"), folder("e", "d"), file("a", "e", 10), file("b", "R", 1)]);
        let ids = ["a", "d", "b", "b"].map(String::from);
        let preview = preview(&index, &ids).unwrap();
        assert_eq!(preview.items.len(), 2);
        assert_eq!((preview.total_size, preview.folder_count), (11, 1));
    }

    #[test]
    fn rejects_items_that_cannot_be_trashed() {
        let mut locked = file("a", "R", 1);
        locked.capabilities.can_trash = false;
        assert_eq!(to_trash(&index(vec![locked]), &["a".into()]).unwrap_err().code, ErrorCode::PermissionDenied);
    }

    #[test]
    fn folders_cannot_move_into_themselves() {
        let index = index(vec![folder("d", "R"), folder("e", "d"), file("a", "R", 1), file("o", "other", 1)]);
        let ids = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        for (moved, target) in [("d", "d"), ("d", "e"), ("a", "outside"), ("a", "o"), ("a", "nope")] {
            let error = to_move(&index, &ids(&[moved]), target).unwrap_err();
            assert_eq!(error.code, ErrorCode::InvalidMove, "{moved} -> {target}");
        }
        assert_eq!(to_move(&index, &ids(&["d", "e", "a", "o"]), "root").unwrap(), ["o"]);
        assert_eq!(to_move(&index, &ids(&["a", "o"]), "e").unwrap(), ["a", "o"]);
    }

    #[test]
    fn never_allows_trashing_every_copy() {
        let index = index(vec![copy("a", "m", 1, "1"), copy("b", "m", 1, "2"), copy("c", "other", 1, "3")]);
        assert!(check_duplicates(&index, &[select("a", &["b"])]).is_ok());
        for bad in [
            vec![select("a", &["a", "b"])],
            vec![select("a", &["b"]), select("b", &["a"])],
            vec![select("a", &["c"])],
            vec![select("missing", &["a"])],
        ] {
            assert_eq!(check_duplicates(&index, &bad).unwrap_err().code, ErrorCode::InvalidSelection);
        }
    }
}
