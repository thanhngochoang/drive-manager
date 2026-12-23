//! Chỉ mục cây thư mục, dựng một lần sau mỗi lần quét hoặc thay đổi.
use std::collections::{HashMap, HashSet};

use crate::{
    drive::models::DriveFile,
    dto::{DriveItem, PathSegment},
};

pub const ROOT: &str = "root";
pub const OUTSIDE: &str = "outside";
const ROOT_NAME: &str = "Drive của tôi";
const OUTSIDE_NAME: &str = "Ngoài folder của bạn";

#[derive(Debug, Clone, Copy, Default)]
pub struct Totals {
    pub size: u64,
    pub file_count: u64,
}

#[derive(Debug, Default)]
pub struct Index {
    root_id: String,
    files: HashMap<String, DriveFile>,
    children: HashMap<String, Vec<String>>,
    totals: HashMap<String, Totals>,
}

impl Index {
    pub fn new(root_id: String, files: Vec<DriveFile>) -> Self {
        let files = files
            .into_iter()
            .filter(|f| f.id != root_id)
            .map(|f| (f.id.clone(), f))
            .collect();
        let mut index = Self { root_id, files, ..Default::default() };
        index.rebuild();
        index
    }

    pub fn get(&self, id: &str) -> Option<&DriveFile> {
        self.files.get(id)
    }

    pub fn live(&self) -> impl Iterator<Item = &DriveFile> {
        self.files.values().filter(|f| !f.trashed)
    }

    /// Các mục đứng đầu trong thùng rác, không gồm mục bị kéo theo folder cha.
    pub fn trash_roots(&self) -> impl Iterator<Item = &DriveFile> {
        self.files.values().filter(|f| f.trashed && self.parent_edge(f).is_none())
    }

    pub fn children(&self, id: &str) -> impl Iterator<Item = &DriveFile> {
        self.children.get(id).into_iter().flatten().filter_map(|id| self.files.get(id))
    }

    pub fn totals(&self, id: &str) -> Totals {
        self.totals.get(id).copied().unwrap_or_default()
    }

    pub fn has_outside(&self) -> bool {
        self.children.get(OUTSIDE).is_some_and(|c| !c.is_empty())
    }

    /// Nằm ngay trong folder của người khác, hoặc không còn folder chứa.
    pub fn is_outside(&self, file: &DriveFile) -> bool {
        !file.trashed && file.parents.first() != Some(&self.root_id) && self.parent_edge(file).is_none()
    }

    /// Folder gốc đồng bộ từ máy tính: nằm ngay trong một folder không có cha. Drive không có dấu hiệu nào rõ hơn.
    pub fn is_synced_top(&self, file: &DriveFile) -> bool {
        let parent = self.parent_edge(file).and_then(|id| self.files.get(id));
        file.is_folder() && parent.is_some_and(|parent| parent.parents.is_empty())
    }

    /// Mục ở folder người khác luôn được thử chuyển, vì app có cách khác khi Google không cho rút ra.
    pub fn can_move(&self, file: &DriveFile) -> bool {
        !file.trashed && (file.capabilities.can_move_item_within_drive || self.is_outside(file))
    }

    /// Mục nằm trong cây của một máy tính, tính cả chính folder của máy tính đó.
    pub fn is_synced(&self, file: &DriveFile) -> bool {
        let mut seen = HashSet::from([file.id.as_str()]);
        let mut top = file;
        while let Some(parent) = self.parent_edge(top).and_then(|id| self.files.get(id)).filter(|f| seen.insert(&f.id)) {
            top = parent;
        }
        !file.trashed && top.is_folder() && top.parents.is_empty()
    }

    /// Các folder chứa mục này, từ gốc đến folder cha.
    pub fn path(&self, file: &DriveFile) -> Vec<PathSegment> {
        let mut path = Vec::new();
        let mut seen = HashSet::from([file.id.as_str()]);
        let mut parent = file.parents.first();
        let top = loop {
            match parent {
                Some(id) if *id == self.root_id => break (ROOT, ROOT_NAME),
                Some(id) => match self.files.get(id) {
                    Some(folder) if seen.insert(&folder.id) => {
                        path.push(PathSegment { id: folder.id.clone(), name: folder.name.clone() });
                        parent = folder.parents.first();
                    }
                    _ => break (OUTSIDE, OUTSIDE_NAME),
                },
                None => break (OUTSIDE, OUTSIDE_NAME),
            }
        };
        path.push(PathSegment { id: top.0.into(), name: top.1.into() });
        path.reverse();
        path
    }

    /// Các folder đã xoá chứa mục này, tính từ mục đứng đầu trong thùng rác.
    pub fn trashed_path(&self, file: &DriveFile) -> Vec<PathSegment> {
        let mut path = Vec::new();
        let mut seen = HashSet::from([file.id.as_str()]);
        let mut current = file;
        while let Some(folder) = self.parent_edge(current).and_then(|id| self.files.get(id)).filter(|f| seen.insert(&f.id)) {
            path.push(PathSegment { id: folder.id.clone(), name: folder.name.clone() });
            current = folder;
        }
        path.reverse();
        path
    }

    pub fn item(&self, file: &DriveFile) -> DriveItem {
        let totals = self.totals(&file.id);
        DriveItem {
            id: file.id.clone(),
            name: file.name.clone(),
            mime_type: file.mime_type.clone(),
            is_folder: file.is_folder(),
            size: totals.size,
            modified_time: file.modified_time.clone(),
            path: self.path(file),
            shared: file.shared,
            can_trash: file.capabilities.can_trash && !file.trashed,
            can_move: self.can_move(file),
            synced: self.is_synced(file),
            file_count: if file.is_folder() { totals.file_count } else { 0 },
        }
    }

    /// Hai folder ảo: gốc Drive và nhóm "ngoài folder của bạn".
    pub fn virtual_item(&self, id: &str) -> Option<DriveItem> {
        let name = match id {
            ROOT => ROOT_NAME,
            OUTSIDE => OUTSIDE_NAME,
            _ => return None,
        };
        let totals = self.totals(id);
        Some(DriveItem {
            id: id.into(),
            name: name.into(),
            mime_type: crate::drive::models::FOLDER_MIME.into(),
            is_folder: true,
            size: totals.size,
            modified_time: None,
            path: vec![],
            shared: false,
            can_trash: false,
            can_move: false,
            synced: false,
            file_count: totals.file_count,
        })
    }

    /// Cập nhật sau khi Drive xác nhận đã đưa vào thùng rác. Trả tổng dung lượng.
    pub fn mark_trashed(&mut self, ids: &[String]) -> u64 {
        let size = ids.iter().map(|id| self.totals(id).size).sum();
        for id in ids {
            for child in self.subtree(id) {
                if let Some(file) = self.files.get_mut(&child) {
                    file.trashed = true;
                    file.explicitly_trashed = child == *id;
                }
            }
        }
        self.rebuild();
        size
    }

    pub fn mark_restored(&mut self, ids: &[String]) -> u64 {
        let size = ids.iter().map(|id| self.totals(id).size).sum();
        for id in ids {
            for child in self.subtree(id) {
                if let Some(file) = self.files.get_mut(&child) {
                    file.trashed = false;
                    file.explicitly_trashed = false;
                }
            }
        }
        self.rebuild();
        size
    }

    /// Id thật trên Drive của folder nhận file; None nếu không phải folder đang dùng.
    pub fn destination(&self, id: &str) -> Option<&str> {
        if id == ROOT {
            return Some(&self.root_id);
        }
        self.files.get(id).filter(|f| f.is_folder() && !f.trashed).map(|f| f.id.as_str())
    }

    pub fn root_id(&self) -> &str {
        &self.root_id
    }

    /// Mọi mục đã biết, gồm cả thùng rác.
    pub fn files(&self) -> impl Iterator<Item = &DriveFile> {
        self.files.values()
    }

    /// Áp dụng thay đổi từ lần quét trước. Drive chỉ báo folder bị xoá, không báo từng mục bên trong.
    pub fn apply(&mut self, updated: Vec<DriveFile>, deleted: &[String]) {
        self.files.extend(updated.into_iter().filter(|f| f.id != self.root_id).map(|f| (f.id.clone(), f)));
        // Theo folder cha gốc, vì mục đã xoá riêng không còn nằm trong cây của folder
        let mut inside: HashMap<String, Vec<String>> = HashMap::new();
        for file in self.files.values() {
            if let Some(parent) = file.parents.first() {
                inside.entry(parent.clone()).or_default().push(file.id.clone());
            }
        }
        let mut gone = deleted.to_vec();
        while let Some(id) = gone.pop() {
            self.files.remove(&id);
            gone.extend(inside.remove(&id).unwrap_or_default());
        }
        self.inherit_trash();
        self.rebuild();
    }

    /// Mục không bị xoá riêng thì theo folder cha: cha vào thùng rác thì vào theo, cha ra thì ra theo.
    fn inherit_trash(&mut self) {
        let mut known: HashMap<String, bool> = HashMap::with_capacity(self.files.len());
        for id in self.files.keys() {
            let mut chain = Vec::new();
            let mut at = id.as_str();
            let trashed = loop {
                if let Some(trashed) = known.get(at) {
                    break *trashed;
                }
                let Some(file) = self.files.get(at) else { break false };
                chain.push(at);
                if file.explicitly_trashed {
                    break true;
                }
                match file.parents.first().filter(|p| self.files.contains_key(*p)) {
                    Some(parent) if !chain.contains(&parent.as_str()) => at = parent,
                    // Cha là gốc Drive, folder của người khác, hoặc vòng lặp: tin dữ liệu của Drive
                    _ => break file.trashed && file.parents.first() != Some(&self.root_id),
                }
            };
            known.extend(chain.into_iter().map(|id| (id.to_owned(), trashed)));
        }
        for (id, trashed) in known {
            if let Some(file) = self.files.get_mut(&id) {
                file.trashed = trashed;
            }
        }
    }

    /// Thay bằng dữ liệu mới Drive vừa trả về, ví dụ sau khi di chuyển.
    pub fn update(&mut self, files: Vec<DriveFile>) {
        self.files.extend(files.into_iter().map(|f| (f.id.clone(), f)));
        self.rebuild();
    }

    pub fn clear_trash(&mut self) {
        self.files.retain(|_, f| !f.trashed);
        self.rebuild();
    }

    /// Mục và mọi thứ bên trong, theo cây đã khử vòng lặp.
    fn subtree(&self, id: &str) -> Vec<String> {
        let mut found = vec![id.to_owned()];
        let mut at = 0;
        while at < found.len() {
            if let Some(children) = self.children.get(&found[at]) {
                found.extend(children.iter().cloned());
            }
            at += 1;
        }
        found
    }

    /// Folder cha trong cùng cây (đang dùng hoặc thùng rác); None nếu mục đứng đầu cây.
    fn parent_edge(&self, file: &DriveFile) -> Option<&str> {
        if file.trashed && file.explicitly_trashed {
            return None;
        }
        let parent = self.files.get(file.parents.first()?)?;
        (parent.is_folder() && parent.trashed == file.trashed).then_some(parent.id.as_str())
    }

    fn rebuild(&mut self) {
        let mut tree = TreeBuilder::default();
        let mut trash_tops = Vec::new();
        for file in self.files.values() {
            match self.parent_edge(file) {
                Some(parent) => tree.edge(parent, &file.id),
                None if file.trashed => trash_tops.push(file.id.as_str()),
                None if file.parents.first() == Some(&self.root_id) => tree.edge(ROOT, &file.id),
                None => tree.edge(OUTSIDE, &file.id),
            }
        }
        tree.grow(ROOT);
        tree.grow(OUTSIDE);
        for top in trash_tops {
            tree.grow(top);
        }
        // Folder lồng vòng tròn không nối tới gốc nào: cắt vòng, đưa vào nhóm bên ngoài.
        for file in self.files.values() {
            if tree.grow(&file.id) && !file.trashed {
                tree.attach(OUTSIDE, &file.id);
            }
        }

        let mut totals: HashMap<String, Totals> = HashMap::with_capacity(tree.order.len());
        // Con luôn đứng sau cha trong `order`, nên duyệt ngược là cộng dồn từ dưới lên.
        for id in tree.order.iter().rev() {
            let mut total = match self.files.get(*id) {
                Some(file) => Totals {
                    size: file.quota_bytes_used,
                    file_count: u64::from(!file.is_folder()),
                },
                None => Totals::default(),
            };
            for child in tree.children.get(id).into_iter().flatten() {
                let child = totals.get(*child).copied().unwrap_or_default();
                total.size += child.size;
                total.file_count += child.file_count;
            }
            totals.insert((*id).to_owned(), total);
        }
        let outside = totals.get(OUTSIDE).copied().unwrap_or_default();
        if let Some(root) = totals.get_mut(ROOT) {
            root.size += outside.size;
            root.file_count += outside.file_count;
        }

        let children = tree
            .children
            .into_iter()
            .map(|(id, ids)| (id.to_owned(), ids.into_iter().map(str::to_owned).collect()))
            .collect();
        self.totals = totals;
        self.children = children;
    }
}

/// Duyệt cây từ các gốc; mỗi mục chỉ xuất hiện một lần nên không thể lặp vô hạn.
#[derive(Default)]
struct TreeBuilder<'a> {
    edges: HashMap<&'a str, Vec<&'a str>>,
    children: HashMap<&'a str, Vec<&'a str>>,
    order: Vec<&'a str>,
    seen: HashSet<&'a str>,
}

impl<'a> TreeBuilder<'a> {
    fn edge(&mut self, parent: &'a str, child: &'a str) {
        self.edges.entry(parent).or_default().push(child);
    }

    fn attach(&mut self, parent: &'a str, child: &'a str) {
        self.children.entry(parent).or_default().push(child);
    }

    /// Trả false nếu mục này đã nằm trong cây.
    fn grow(&mut self, start: &'a str) -> bool {
        if !self.seen.insert(start) {
            return false;
        }
        let mut stack = vec![start];
        while let Some(id) = stack.pop() {
            self.order.push(id);
            for child in self.edges.get(id).cloned().unwrap_or_default() {
                if self.seen.insert(child) {
                    self.attach(id, child);
                    stack.push(child);
                }
            }
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::testing::*;

    fn names(path: &[PathSegment]) -> Vec<&str> {
        path.iter().map(|p| p.name.as_str()).collect()
    }

    #[test]
    fn sums_nested_folders_and_builds_path() {
        let index = index(vec![
            folder("video", "R"),
            folder("wedding", "video"),
            file("a", "wedding", 100),
            file("b", "video", 5),
        ]);
        assert_eq!(index.totals("video").size, 105);
        assert_eq!(index.totals(ROOT).file_count, 2);
        let a = index.item(index.get("a").unwrap());
        assert_eq!(names(&a.path), ["Drive của tôi", "video", "wedding"]);
    }

    #[test]
    fn missing_parent_goes_outside_and_counts_in_root() {
        let index = index(vec![file("a", "someone-else", 7), file("b", "R", 1)]);
        assert!(index.has_outside());
        assert_eq!(index.totals(OUTSIDE).size, 7);
        assert_eq!(index.totals(ROOT).size, 8);
        assert_eq!(names(&index.path(index.get("a").unwrap())), ["Ngoài folder của bạn"]);
    }

    #[test]
    fn folder_cycle_terminates_and_keeps_size() {
        let index = index(vec![folder("x", "y"), folder("y", "x"), file("a", "x", 9)]);
        assert_eq!(index.totals(ROOT).size, 9);
        assert_eq!(index.path(index.get("a").unwrap())[0].id, OUTSIDE);
    }

    #[test]
    fn trashing_folder_moves_descendants_and_restore_reverts() {
        let mut index = index(vec![folder("d", "R"), file("a", "d", 10), file("b", "R", 1)]);
        assert_eq!(index.mark_trashed(&["d".into()]), 10);
        assert_eq!(index.totals(ROOT).size, 1);
        assert_eq!(index.trash_roots().map(|f| &f.id).collect::<Vec<_>>(), ["d"]);
        assert_eq!(index.totals("d").size, 10);
        assert_eq!(index.mark_restored(&["d".into()]), 10);
        assert_eq!(index.totals(ROOT).size, 11);
        assert_eq!(index.trash_roots().count(), 0);
    }

    #[test]
    fn separately_trashed_child_stays_in_trash_after_parent_restore() {
        let mut index = index(vec![folder("d", "R"), file("a", "d", 10), file("b", "d", 2)]);
        index.mark_trashed(&["a".into()]);
        index.mark_trashed(&["d".into()]);
        index.mark_restored(&["d".into()]);
        assert!(index.get("a").unwrap().trashed);
        assert!(!index.get("b").unwrap().trashed);
    }

    #[test]
    fn changes_reach_items_inside_changed_folders() {
        let trashed = |f: DriveFile| DriveFile { trashed: true, explicitly_trashed: true, ..f };
        let mut index = index(vec![folder("d", "R"), folder("e", "d"), file("a", "e", 10), file("b", "d", 2), file("c", "R", 1)]);
        index.apply(vec![trashed(folder("d", "R")), file("new", "R", 4)], &[]);
        assert_eq!(index.totals(ROOT).size, 5);
        assert!(!index.has_outside());
        assert!(index.get("a").unwrap().trashed);

        index.apply(vec![folder("d", "R"), trashed(file("b", "d", 2))], &["c".into()]);
        assert_eq!(index.totals(ROOT).size, 14);
        assert_eq!(index.trash_roots().map(|f| &f.id).collect::<Vec<_>>(), ["b"]);

        // "a" được chuyển ra ngoài trước khi folder bị xoá hẳn
        index.apply(vec![file("a", "R", 10)], &["d".into()]);
        assert_eq!(index.totals(ROOT).size, 14);
        assert!(index.get("e").is_none() && index.get("b").is_none());
    }

    #[test]
    fn handles_100k_files_quickly() {
        let mut files: Vec<_> = (0..1000).map(|i| folder(&format!("d{i}"), if i == 0 { "R" } else { "d0" })).collect();
        files.extend((0..100_000).map(|i| file(&format!("f{i}"), &format!("d{}", i % 1000), 1)));
        let start = std::time::Instant::now();
        assert_eq!(index(files).totals(ROOT).size, 100_000);
        assert!(start.elapsed().as_secs() < 5);
    }
}
