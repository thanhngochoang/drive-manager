//! Tính cách gộp các folder cùng tên trong cùng một folder. Chỉ tính, chưa đổi gì trên Drive.
use std::{
    cmp::Reverse,
    collections::{BTreeMap, HashMap, HashSet},
};

use unicode_normalization::UnicodeNormalization;

use super::{files::name_key, index::{Index, ROOT}};
use crate::{
    drive::models::DriveFile,
    dto::{DuplicateGroup, MergeGroup, MergePreview, MergeTarget},
    error::{AppError, ErrorCode, Result},
};

const MAX_LISTED: usize = 50;

/// Các folder cùng tên: giữ `keep`, dồn `others` vào đó.
pub struct Group {
    pub keep: String,
    pub others: Vec<String>,
}

pub struct Move {
    pub id: String,
    pub parents: Vec<String>,
    pub target: String,
}

/// File giống hệt file `keeper` cùng tên ở nơi gộp vào.
pub struct Copy {
    pub keeper: String,
    pub item: Move,
}

#[derive(Default)]
pub struct Plan {
    pub groups: Vec<Group>,
    pub moves: Vec<Move>,
    pub copies: Vec<Copy>,
    /// Các folder sẽ trống, theo từng tầng từ ngoài vào trong
    pub emptied: Vec<Vec<String>>,
}

impl Plan {
    pub fn steps(&self) -> usize {
        self.moves.len() + self.copies.len() + self.emptied.iter().map(Vec::len).sum::<usize>()
    }
}

/// Một folder: gộp nó với các folder cùng tên bên cạnh. Nhiều folder: gộp đúng các folder đó.
/// Mọi cách đều gộp tiếp các folder cùng tên ở bên trong, nên bỏ qua nhóm đã nằm trong một nhóm khác.
pub fn plan<'a>(index: &'a Index, targets: &'a [MergeTarget]) -> Result<Plan> {
    let mut planner = Planner {
        index,
        preferred: targets.iter().filter_map(|t| t.keep_id.as_deref()).collect(),
        plan: Plan::default(),
    };
    if let [MergeTarget { folder_ids, .. }] = targets {
        if let [id] = &folder_ids[..] {
            planner.same_name(id).ok_or_else(missing)?;
            return Ok(planner.plan);
        }
    }
    let mut chosen: HashMap<&str, usize> = HashMap::new();
    for (at, id) in targets.iter().enumerate().flat_map(|(at, t)| t.folder_ids.iter().map(move |id| (at, id))) {
        if *chosen.entry(id).or_insert(at) != at {
            return Err(AppError::new(ErrorCode::InvalidSelection, "một folder nằm trong hai nhóm gộp"));
        }
    }
    if targets.is_empty() {
        return Err(missing());
    }
    for (at, target) in targets.iter().enumerate() {
        let ids: HashSet<&str> = target.folder_ids.iter().map(String::as_str).collect();
        if target.keep_id.as_deref().is_some_and(|keep| !ids.contains(keep)) {
            return Err(missing());
        }
        let folders = ids.iter().map(|id| mergeable(index, id).ok_or_else(missing)).collect::<Result<Vec<_>>>()?;
        let mut covered = 0;
        for folder in &folders {
            let path = index.path(folder);
            let outer: Vec<_> = path.iter().filter_map(|p| chosen.get(p.id.as_str())).collect();
            if outer.contains(&&at) {
                return Err(nested());
            }
            covered += usize::from(!outer.is_empty());
        }
        if covered == 0 {
            let (keep, others) = planner.split(folders).ok_or_else(missing)?;
            planner.gather(&keep.id, &others, 0);
        } else if covered < folders.len() {
            return Err(nested());
        }
    }
    Ok(planner.plan)
}

/// Mọi nhóm folder cùng tên nằm trong cùng một folder, nhóm nhiều folder trước. Trong nhóm, folder nên giữ đứng đầu.
pub fn same_name_groups(index: &Index) -> Vec<DuplicateGroup> {
    let mut found: BTreeMap<(&str, String), Vec<&DriveFile>> = BTreeMap::new();
    for folder in index.live().filter(|f| f.is_folder()) {
        if let Some(parent) = folder.parents.first() {
            found.entry((parent, name_of(folder))).or_default().push(folder);
        }
    }
    let planner = Planner { index, preferred: HashSet::new(), plan: Plan::default() };
    let mut groups: Vec<_> = found
        .into_iter()
        .filter(|(_, same)| same.len() > 1 && !same.iter().any(|f| index.is_synced(f)))
        .filter_map(|((parent, name), same)| {
            let (keep, others) = planner.split(same)?;
            let files: Vec<_> = std::iter::once(keep).chain(others).map(|f| index.item(f)).collect();
            Some(DuplicateGroup { key: format!("{parent}/{name}"), size: files.iter().map(|f| f.size).max()?, files })
        })
        .collect();
    groups.sort_by_cached_key(|group| (Reverse(group.files.len()), name_key(&group.files[0].name)));
    groups
}

fn missing() -> AppError {
    AppError::new(ErrorCode::NotFound, "không tìm thấy folder để gộp")
}

fn nested() -> AppError {
    AppError::new(ErrorCode::NestedFolders, "folder nằm trong folder khác được chọn")
}

/// Folder đồng bộ từ máy tính thì không gộp, vì sẽ xoá file trên máy đó.
fn mergeable<'a>(index: &'a Index, id: &str) -> Option<&'a DriveFile> {
    index.get(id).filter(|f| f.is_folder() && !f.trashed && !index.is_synced(f))
}

pub fn preview(index: &Index, targets: &[MergeTarget]) -> Result<MergePreview> {
    let plan = plan(index, targets)?;
    let folders = plan.groups.iter().flat_map(|group| group.others.iter().chain([&group.keep]));
    Ok(MergePreview {
        shared_count: folders.filter(|id| index.get(id).is_some_and(|f| f.shared)).count(),
        group_count: plan.groups.len(),
        removed_count: plan.groups.iter().map(|group| group.others.len()).sum(),
        move_count: plan.moves.len(),
        copy_count: plan.copies.len(),
        groups: plan
            .groups
            .iter()
            .take(MAX_LISTED)
            .filter_map(|group| Some(MergeGroup { folder: index.item(index.get(&group.keep)?), count: group.others.len() + 1 }))
            .collect(),
    })
}

fn name_of(file: &DriveFile) -> String {
    file.name.nfc().collect()
}

struct Planner<'a> {
    index: &'a Index,
    /// Các folder người dùng muốn giữ
    preferred: HashSet<&'a str>,
    plan: Plan,
}

impl<'a> Planner<'a> {
    fn same_name(&mut self, id: &str) -> Option<()> {
        if id == ROOT {
            self.gather(ROOT, &[], 0);
            return Some(());
        }
        let folder = mergeable(self.index, id)?;
        let same = match folder.parents.first() {
            Some(parent) => {
                let name = name_of(folder);
                self.index.live().filter(|f| f.is_folder() && f.parents.first() == Some(parent) && name_of(f) == name).collect()
            }
            None => vec![folder],
        };
        let (keep, others) = self.split(same)?;
        self.gather(&keep.id, &others, 0);
        Some(())
    }

    /// Không chọn thì giữ folder có nhiều mục nhất để phải chuyển ít nhất; bằng nhau thì giữ cái tạo trước.
    fn split(&self, mut same: Vec<&'a DriveFile>) -> Option<(&'a DriveFile, Vec<&'a DriveFile>)> {
        same.sort_by_cached_key(|f| {
            let items = self.index.children(&f.id).count();
            (!self.preferred.contains(f.id.as_str()), Reverse(items), f.created_time.clone(), f.id.clone())
        });
        let mut same = same.into_iter();
        Some((same.next()?, same.collect()))
    }

    /// Dồn nội dung của `others` vào `target`, rồi làm tiếp với các folder con.
    fn gather(&mut self, target: &str, others: &[&'a DriveFile], depth: usize) {
        if !others.is_empty() {
            let others: Vec<_> = others.iter().map(|f| f.id.clone()).collect();
            if self.plan.emptied.len() <= depth {
                self.plan.emptied.resize_with(depth + 1, Vec::new);
            }
            self.plan.emptied[depth].extend(others.iter().cloned());
            self.plan.groups.push(Group { keep: target.into(), others });
        }
        let mut folders: BTreeMap<String, Vec<&'a DriveFile>> = BTreeMap::new();
        let mut files = HashMap::new();
        // File có sẵn ở nơi gộp vào được xét trước, nên không bao giờ bị coi là bản thừa
        for file in self.index.children(target).filter(|f| !f.trashed) {
            if file.is_folder() {
                folders.entry(name_of(file)).or_default().push(file);
            } else if let Some(key) = file.content_key() {
                files.entry((name_of(file), key)).or_insert(file.id.as_str());
            }
        }
        for file in others.iter().flat_map(|folder| self.index.children(&folder.id)).filter(|f| !f.trashed) {
            if file.is_folder() {
                folders.entry(name_of(file)).or_default().push(file);
                continue;
            }
            let item = moving(file, target);
            let Some(key) = file.content_key() else {
                self.plan.moves.push(item);
                continue;
            };
            match files.get(&(name_of(file), key)) {
                Some(keeper) => self.plan.copies.push(Copy { keeper: keeper.to_string(), item }),
                None => {
                    files.insert((name_of(file), key), &file.id);
                    self.plan.moves.push(item);
                }
            }
        }
        for same in folders.into_values() {
            let Some((keep, rest)) = self.split(same) else { continue };
            if others.iter().any(|folder| keep.parents.first() == Some(&folder.id)) {
                self.plan.moves.push(moving(keep, target));
            }
            self.gather(&keep.id, &rest, depth + 1);
        }
    }
}

fn moving(file: &DriveFile, target: &str) -> Move {
    Move { id: file.id.clone(), parents: file.parents.clone(), target: target.into() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::testing::*;

    fn named(name: &str, file: DriveFile) -> DriveFile {
        DriveFile { name: name.into(), ..file }
    }

    fn same(name: &str, md5: &str, id: &str, parent: &str) -> DriveFile {
        DriveFile { md5_checksum: Some(md5.into()), ..named(name, file(id, parent, 5)) }
    }

    fn sample() -> Index {
        index(vec![
            folder("p", "R"),
            // Tên có dấu dựng sẵn và tổ hợp là một
            named("Đà Lạt", folder("a", "p")), named("Đa\u{300} La\u{323}t", folder("b", "p")), named("Đà Lạt", folder("far", "R")),
            same("1.jpg", "m1", "a1", "a"), same("2.jpg", "m2", "a2", "a"), named("sub", folder("as", "a")), file("a3", "as", 1),
            same("1.jpg", "m1", "b1", "b"), same("2.jpg", "khác", "b2", "b"),
            named("sub", folder("bs", "b")), file("b3", "bs", 1), file("b4", "bs", 1),
        ])
    }

    fn target(ids: &[&str], keep: Option<&str>) -> MergeTarget {
        MergeTarget { folder_ids: ids.iter().map(|id| id.to_string()).collect(), keep_id: keep.map(Into::into) }
    }

    fn auto(index: &Index, id: &str) -> Result<Plan> {
        plan(index, &[target(&[id], None)])
    }

    fn sorted<'a>(ids: impl Iterator<Item = &'a String>) -> Vec<&'a str> {
        let mut ids: Vec<_> = ids.map(String::as_str).collect();
        ids.sort();
        ids
    }

    #[test]
    fn merges_siblings_and_everything_inside() {
        let index = sample();
        for id in ["a", "b", "p", ROOT] {
            let plan = auto(&index, id).unwrap();
            assert_eq!(plan.emptied.iter().flatten().collect::<Vec<_>>(), ["b", "as"], "{id}");
            // "bs" nhiều mục hơn nên được giữ và chuyển sang "a"; "2.jpg" khác nội dung nên giữ cả hai
            assert_eq!(sorted(plan.moves.iter().map(|m| &m.id)), ["a3", "b2", "bs"]);
            assert_eq!(plan.copies.iter().map(|c| (c.item.id.as_str(), c.keeper.as_str())).collect::<Vec<_>>(), [("b1", "a1")]);
            assert_eq!(plan.steps(), 6);
        }
        let preview = preview(&index, &[target(&["p"], None)]).unwrap();
        assert_eq!((preview.group_count, preview.removed_count, preview.move_count, preview.copy_count), (2, 2, 3, 1));
        assert_eq!((preview.groups[0].folder.id.as_str(), preview.groups[0].count), ("a", 2));
    }

    #[test]
    fn leaves_other_places_alone() {
        let index = sample();
        // Cùng tên nhưng ở folder khác
        assert_eq!(auto(&index, "far").unwrap().steps(), 0);
        assert!(auto(&index, "a1").is_err() && auto(&index, "missing").is_err());
        let computer = DriveFile { parents: vec![], ..folder("pc", "") };
        let index = super::super::testing::index(vec![computer, named("x", folder("x1", "pc")), named("x", folder("x2", "pc"))]);
        assert!(auto(&index, "x1").is_err());
    }

    #[test]
    fn merges_exactly_the_chosen_folders() {
        let index = sample();
        // Khác tên, khác chỗ; "a" cùng tên với "b" nhưng không được chọn nên giữ nguyên
        let picked = plan(&index, &[target(&["far", "b", "b"], Some("far"))]).unwrap();
        assert_eq!((picked.groups[0].keep.as_str(), &picked.groups[0].others), ("far", &vec!["b".to_string()]));
        assert_eq!(sorted(picked.moves.iter().map(|m| &m.id)), ["b1", "b2", "bs"]);
        assert!(picked.moves.iter().all(|m| m.target == "far"));
        // Không nói giữ folder nào thì giữ folder nhiều mục nhất
        assert_eq!(plan(&index, &[target(&["far", "b"], None)]).unwrap().groups[0].keep, "b");
        let code = |chosen: &[&str], keep| plan(&index, &[target(chosen, keep)]).err().unwrap().code;
        assert_eq!(code(&["p", "bs"], None), ErrorCode::NestedFolders);
        assert_eq!(code(&["far", "b"], Some("a")), ErrorCode::NotFound);
        assert_eq!(code(&["far", "a1"], None), ErrorCode::NotFound);
        assert_eq!(code(&[], None), ErrorCode::NotFound);
    }

    #[test]
    fn lists_every_group_of_same_name_siblings() {
        let index = index(vec![
            folder("p", "R"), named("x", folder("a", "p")), named("x", folder("b", "p")), file("b1", "b", 7),
            named("x", folder("elsewhere", "R")), named("x", file("not-a-folder", "R", 1)),
            named("y", folder("c", "b")), named("y", folder("d", "b")), named("y", folder("e", "b")),
        ]);
        let groups = same_name_groups(&index);
        let ids: Vec<Vec<_>> = groups.iter().map(|g| g.files.iter().map(|f| f.id.as_str()).collect()).collect();
        // "b" nhiều mục hơn nên đứng đầu nhóm của nó
        assert_eq!(ids, [vec!["c", "d", "e"], vec!["b", "a"]]);
    }

    #[test]
    fn merges_many_groups_at_once() {
        let index = index(vec![
            named("x", folder("a", "R")), named("x", folder("b", "R")), file("b1", "b", 1),
            named("y", folder("c", "b")), named("y", folder("d", "b")), file("c1", "c", 1),
            named("z", folder("e", "R")), named("z", folder("f", "R")), file("f1", "f", 1),
        ]);
        // Nhóm "y" nằm trong "b" nên được gộp cùng nhóm "x", vẫn giữ đúng folder đã chọn
        let targets = [target(&["c", "d"], Some("d")), target(&["a", "b"], Some("a")), target(&["e", "f"], None)];
        let all = plan(&index, &targets).unwrap();
        let mut groups: Vec<_> = all.groups.iter().map(|g| (g.keep.as_str(), g.others[0].as_str())).collect();
        groups.sort();
        assert_eq!(groups, [("a", "b"), ("d", "c"), ("f", "e")]);
        assert_eq!(sorted(all.moves.iter().map(|m| &m.id)), ["b1", "c1", "d"]);
        let code = |targets: &[MergeTarget]| plan(&index, targets).err().unwrap().code;
        assert_eq!(code(&[target(&["a", "b"], None), target(&["b", "e"], None)]), ErrorCode::InvalidSelection);
        assert_eq!(code(&[target(&["a", "b"], None), target(&["c", "e"], None)]), ErrorCode::NestedFolders);
        assert_eq!(code(&[]), ErrorCode::NotFound);
    }
}
