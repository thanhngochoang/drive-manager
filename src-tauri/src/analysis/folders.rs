//! Nội dung một folder, dùng cho màn hình Folder nặng và Sơ đồ thư mục.
use std::{cmp::Ordering, collections::HashSet};

use super::{
    files::{self, fold, heaviest_first, name_key},
    index::{Index, OUTSIDE, ROOT},
};
use crate::{
    drive::models::DriveFile,
    dto::{DriveItem, FolderView, Page, SortKey},
};

#[derive(Clone, Copy)]
pub struct Sort {
    pub key: SortKey,
    pub descending: bool,
}

impl Sort {
    pub const HEAVIEST: Self = Self { key: SortKey::Size, descending: true };
}

pub fn view(index: &Index, id: &str, sort: Sort, offset: usize, limit: usize) -> Option<FolderView> {
    Some(FolderView { folder: opened(index, id)?, children: contents(index, id, sort, offset, limit) })
}

/// Tìm theo tên trong folder và mọi folder con; ở gốc thì gồm cả nhóm ngoài folder của bạn.
pub fn search(index: &Index, id: &str, text: &str, sort: Sort, offset: usize, limit: usize) -> Option<FolderView> {
    let folder = opened(index, id)?;
    let needle = fold(text.trim());
    let mut waiting = vec![id];
    if id == ROOT {
        waiting.push(OUTSIDE);
    }
    let mut seen = HashSet::new();
    let mut found = Vec::new();
    while let Some(parent) = waiting.pop() {
        for file in index.children(parent).filter(|f| seen.insert(f.id.as_str())) {
            if file.is_folder() {
                waiting.push(&file.id);
            }
            if fold(&file.name).contains(&needle) {
                found.push(file);
            }
        }
    }
    arrange(index, &mut found, sort);
    Some(FolderView { folder, children: files::page(index, &found, offset, limit) })
}

fn opened(index: &Index, id: &str) -> Option<DriveItem> {
    match index.virtual_item(id) {
        Some(item) => Some(item),
        None => Some(index.item(index.get(id).filter(|f| f.is_folder() && !f.trashed)?)),
    }
}

/// Bên trong một folder đã xoá; đường dẫn chỉ gồm phần nằm trong thùng rác.
pub fn trashed(index: &Index, id: &str, offset: usize, limit: usize) -> Option<FolderView> {
    let file = index.get(id).filter(|f| f.is_folder() && f.trashed)?;
    let folder = DriveItem { path: index.trashed_path(file), ..index.item(file) };
    let mut children = contents(index, id, Sort::HEAVIEST, offset, limit);
    // Vị trí đã có ở folder; để ở từng mục thì bấm vào sẽ ra trang không mở được folder đã xoá
    children.items.iter_mut().for_each(|item| item.path.clear());
    Some(FolderView { folder, children })
}

fn contents(index: &Index, id: &str, sort: Sort, offset: usize, limit: usize) -> Page<DriveItem> {
    let mut files: Vec<_> = index.children(id).collect();
    arrange(index, &mut files, sort);
    let size_of = |file: &DriveFile| index.totals(&file.id).size;
    let mut total_size: u64 = files.iter().map(|f| size_of(f)).sum();
    let mut items: Vec<_> = files.into_iter().map(Some).collect();
    if id == ROOT && index.has_outside() {
        let size = index.totals(OUTSIDE).size;
        let at = items.partition_point(|file| {
            file.is_some_and(|f| match sort.key {
                SortKey::Size if sort.descending => size_of(f) >= size,
                SortKey::Size => size_of(f) <= size,
                // Nhóm do app đặt ra, không có ngày, nên luôn đứng sau các folder thật
                SortKey::Name | SortKey::ModifiedTime => f.is_folder(),
            })
        });
        items.insert(at, None);
        total_size += size;
    }
    Page {
        total: items.len(),
        total_size,
        items: items
            .into_iter()
            .skip(offset)
            .take(limit)
            .filter_map(|file| match file {
                Some(file) => Some(index.item(file)),
                None => index.virtual_item(OUTSIDE),
            })
            .collect(),
    }
}

/// Theo dung lượng thì folder và file lẫn nhau; theo tên hoặc ngày thì folder đứng trước như trên Drive.
fn arrange(index: &Index, files: &mut [&DriveFile], sort: Sort) {
    let directed = |order: Ordering| if sort.descending { order.reverse() } else { order };
    match sort.key {
        SortKey::Size => {
            heaviest_first(index, files);
            if !sort.descending {
                files.reverse();
            }
        }
        SortKey::ModifiedTime => files.sort_by(|a, b| {
            b.is_folder()
                .cmp(&a.is_folder())
                .then_with(|| directed(a.modified_time.cmp(&b.modified_time)))
                .then_with(|| a.id.cmp(&b.id))
        }),
        SortKey::Name => {
            files.sort_by_cached_key(|f| (name_key(&f.name), f.id.clone()));
            if sort.descending {
                files.reverse();
            }
            files.sort_by_key(|f| !f.is_folder());
        }
    }
}

/// Chỉ các folder con, xếp theo tên; dùng cho hộp thoại chọn nơi chuyển đến.
pub fn subfolders(index: &Index, id: &str, offset: usize, limit: usize) -> Option<FolderView> {
    let view = view(index, id, Sort::HEAVIEST, 0, 0)?;
    let mut folders: Vec<_> = index.children(id).filter(|f| f.is_folder()).collect();
    folders.sort_by_cached_key(|f| (name_key(&f.name), f.id.clone()));
    let children = Page {
        total: folders.len(),
        total_size: folders.iter().map(|f| index.totals(&f.id).size).sum(),
        items: folders.into_iter().skip(offset).take(limit).map(|f| index.item(f)).collect(),
    };
    Some(FolderView { children, ..view })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::testing::*;

    #[test]
    fn root_lists_heaviest_first_including_outside_group() {
        let index = index(vec![folder("d", "R"), file("a", "d", 10), file("b", "R", 50), file("x", "other", 20)]);
        let view = view(&index, ROOT, Sort::HEAVIEST, 0, 10).unwrap();
        let ids: Vec<_> = view.children.items.iter().map(|i| i.id.as_str()).collect();
        assert_eq!(ids, ["b", OUTSIDE, "d"]);
        assert_eq!(view.folder.size, 80);
        assert_eq!(view.children.total_size, 80);
    }

    #[test]
    fn sorts_by_name_or_date_with_folders_first() {
        let dated = |file: DriveFile, name: &str, time: &str| DriveFile {
            name: name.into(), modified_time: Some(time.into()), ..file
        };
        let index = index(vec![
            dated(folder("oct", "R"), "2023-10-01", "2024-01-01"),
            dated(folder("sep", "R"), "2023-09-31", "2024-03-01"),
            dated(file("a", "R", 9), "2023-01-01.jpg", "2024-02-01"),
            file("x", "other", 1),
        ]);
        let ids = |key, descending| {
            let items = view(&index, ROOT, Sort { key, descending }, 0, 10).unwrap().children.items;
            items.into_iter().map(|i| i.id).collect::<Vec<_>>()
        };
        assert_eq!(ids(SortKey::Name, false), ["sep", "oct", OUTSIDE, "a"]);
        assert_eq!(ids(SortKey::Name, true), ["oct", "sep", OUTSIDE, "a"]);
        assert_eq!(ids(SortKey::ModifiedTime, true), ["sep", "oct", OUTSIDE, "a"]);
        assert_eq!(ids(SortKey::Size, false).last().unwrap(), "a");
    }

    #[test]
    fn searches_every_level_without_accents() {
        let named = |file: DriveFile, name: &str| DriveFile { name: name.into(), ..file };
        let index = index(vec![
            named(folder("a", "R"), "Ảnh"),
            named(folder("b", "a"), "Đám cưới"),
            named(file("c", "b", 5), "dam-cuoi 1.jpg"),
            named(file("d", "R", 9), "khác"),
            named(file("e", "other", 1), "ĐÁM CƯỚI cũ"),
        ]);
        let ids = |id, text| {
            let sort = Sort { key: SortKey::Name, descending: false };
            let items = search(&index, id, text, sort, 0, 10).unwrap().children.items;
            items.into_iter().map(|i| i.id).collect::<Vec<_>>()
        };
        assert_eq!(ids(ROOT, " dam cuoi"), ["b", "e"]);
        assert_eq!(ids(ROOT, "cuoi"), ["b", "e", "c"]);
        assert_eq!(ids("b", "cuoi"), ["c"]);
        assert!(search(&index, "d", "x", Sort::HEAVIEST, 0, 10).is_none());
    }

    #[test]
    fn subfolders_are_sorted_by_name_without_files_or_outside_group() {
        let index = index(vec![folder("b", "R"), folder("A", "R"), file("c", "R", 9), file("x", "other", 1)]);
        let children = subfolders(&index, ROOT, 0, 10).unwrap().children;
        assert_eq!(children.items.iter().map(|i| i.id.as_str()).collect::<Vec<_>>(), ["A", "b"]);
        assert_eq!(children.total, 2);
    }

    #[test]
    fn trashed_folders_open_only_from_the_trash() {
        let gone = |file: DriveFile, explicit| DriveFile { trashed: true, explicitly_trashed: explicit, ..file };
        let index = index(vec![
            folder("live", "R"),
            gone(folder("a", "live"), true),
            gone(folder("b", "a"), false),
            gone(file("photo", "b", 7), false),
            // Bị xoá riêng từ trước nên là một mục riêng trong thùng rác
            gone(file("own", "a", 5), true),
        ]);
        let ids = |view: &FolderView| view.children.items.iter().map(|i| i.id.clone()).collect::<Vec<_>>();
        let a = trashed(&index, "a", 0, 10).unwrap();
        assert_eq!((ids(&a), a.folder.size, a.folder.path.len()), (vec!["b".to_string()], 7, 0));
        let b = trashed(&index, "b", 0, 10).unwrap();
        assert!(b.children.items[0].path.is_empty());
        assert_eq!((ids(&b), b.folder.path[0].id.as_str()), (vec!["photo".to_string()], "a"));
        assert!(trashed(&index, "live", 0, 10).is_none() && trashed(&index, "photo", 0, 10).is_none());
        assert!(view(&index, "a", Sort::HEAVIEST, 0, 10).is_none());
    }

    #[test]
    fn files_and_unknown_ids_are_not_folders() {
        let index = index(vec![file("a", "R", 1)]);
        assert!(view(&index, "a", Sort::HEAVIEST, 0, 10).is_none());
        assert!(view(&index, "nope", Sort::HEAVIEST, 0, 10).is_none());
    }
}
