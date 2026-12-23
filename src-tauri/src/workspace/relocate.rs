//! Chuyển file và folder sang folder khác.
use std::sync::Mutex;

use futures::{future::BoxFuture, stream, FutureExt, StreamExt};
use unicode_normalization::UnicodeNormalization;

use super::{cleanup::PARALLEL, merge::Targets, progress::{Counter, WorkGuard}, Workspace};
use crate::{
    analysis::{index::Index, selection},
    drive::{client::DriveClient, models::DriveFile},
    dto::{BatchProgress, BatchResult, DriveItem, LogAction},
    error::{AppError, ErrorCode, Result},
};

const REFUSED: [ErrorCode; 3] = [ErrorCode::PermissionDenied, ErrorCode::BadRequest, ErrorCode::NotFound];

struct Moving {
    id: String,
    name: String,
    parents: Vec<String>,
    /// Nằm ngay trong folder của người khác, hoặc không có folder cha
    outside: bool,
    /// Các mục của người dùng ở bên trong, chỉ có khi Google có thể không cho rút cả folder ra
    children: Vec<Moving>,
}

impl Moving {
    fn new(index: &Index, file: &DriveFile) -> Self {
        let outside = index.is_outside(file);
        let children = if outside || index.is_synced_top(file) {
            index.children(&file.id).map(|child| Self::new(index, child)).collect()
        } else {
            vec![]
        };
        Self { id: file.id.clone(), name: file.name.clone(), parents: file.parents.clone(), outside, children }
    }
}

#[derive(Default)]
struct Moved {
    /// Thông tin mới của các mục đã đổi chỗ, gồm cả folder vừa tạo
    files: Vec<DriveFile>,
    failed: Vec<(String, AppError)>,
    /// Phải tạo folder mới, còn folder cũ vẫn ở chỗ người khác
    rebuilt: bool,
}

impl Workspace {
    /// Tạo folder trong lúc chọn nơi đến. Đã có folder cùng tên thì trả về folder đó.
    pub async fn create_folder(&self, parent_id: &str, name: &str) -> Result<DriveItem> {
        let name: String = name.trim().nfc().collect();
        if name.is_empty() {
            return Err(AppError::new(ErrorCode::BadRequest, "tên folder trống"));
        }
        let missing = || AppError::new(ErrorCode::NotFound, "không tìm thấy folder");
        let parent = self.read(|data| data.index.destination(parent_id).map(str::to_owned).ok_or_else(missing))?;
        let (folder, _) = Targets::default().folder(&*self.client()?, &name, &parent).await?;
        let id = folder.id.clone();
        self.change(|data| data.index.update(vec![folder]));
        self.read(|data| data.index.get(&id).map(|file| data.index.item(file)).ok_or_else(missing))
    }

    pub async fn move_to(
        &self,
        ids: &[String],
        folder_id: &str,
        on_progress: impl Fn(BatchProgress) + Send + Sync,
    ) -> Result<BatchResult> {
        let _working = WorkGuard::new(&self.working);
        let _busy = self.busy.lock().await;
        let (target, items) = self.read(|data| {
            let index = &data.index;
            let items: Vec<_> = selection::to_move(index, ids, folder_id)?
                .into_iter()
                .filter_map(|id| index.get(&id))
                .map(|file| Moving::new(index, file))
                .collect();
            Ok((index.destination(folder_id).unwrap_or(folder_id).to_owned(), items))
        })?;
        let client = self.client()?;
        let mover = Mover { client: &client, counter: Counter::new(items.len(), &on_progress), targets: Targets::default(), created: Mutex::default() };
        let outcomes: Vec<_> = stream::iter(items)
            .map(|item| {
                let (mover, target) = (&mover, &target);
                async move {
                    let outcome = mover.relocate(&item, target).await;
                    (item.id, outcome)
                }
            })
            .buffered(PARALLEL)
            .collect()
            .await;
        let mut result = BatchResult::default();
        let mut files = Vec::new();
        for (id, outcome) in outcomes {
            match outcome {
                Ok(moved) => {
                    if moved.rebuilt {
                        result.left_behind.push(id.clone());
                    }
                    if moved.failed.is_empty() {
                        result.succeeded.push(id);
                    }
                    files.extend(moved.files);
                    result.failed.extend(moved.failed.into_iter().map(|(id, error)| self.failure(id, error)));
                }
                Err(error) => result.failed.push(self.failure(id, error)),
            }
        }
        mover.clean_up(&files).await;
        self.change(|data| data.index.update(files));
        Ok(self.logged(LogAction::Move, result))
    }
}

/// Kết quả thử chuyển nguyên một mục.
enum Whole {
    Moved(DriveFile),
    /// Google không cho rút folder ra; `folder` là folder cùng tên ở nơi đến, có sẵn hoặc vừa tạo
    Refused { folder: DriveFile, reason: AppError },
}

/// Một lần di chuyển, kèm số mục đã xong để báo cho người dùng.
struct Mover<'a> {
    client: &'a DriveClient,
    counter: Counter<'a>,
    targets: Targets,
    /// Các folder vừa tạo, để dọn nếu cuối cùng vẫn trống
    created: Mutex<Vec<String>>,
}

impl Mover<'_> {
    fn relocate<'a>(&'a self, item: &'a Moving, target: &'a str) -> BoxFuture<'a, Result<Moved>> {
        async move {
            match self.move_whole(item, target).await {
                Ok(Whole::Moved(file)) => {
                    self.counter.finished(true);
                    Ok(Moved { files: vec![file], ..Default::default() })
                }
                Ok(Whole::Refused { folder, reason }) => self.move_contents(item, folder).await.ok_or(reason),
                Err(error) => {
                    self.counter.finished(false);
                    Err(error)
                }
            }
        }
        .boxed()
    }

    async fn move_whole(&self, item: &Moving, target: &str) -> Result<Whole> {
        // Người khác có thể đã đổi folder cha hoặc quyền từ lần quét trước
        let parents = if item.outside { self.client.get(&item.id).await?.parents } else { item.parents.clone() };
        let refused = match self.client.set_parent(&item.id, target, &parents).await {
            Ok(file) => return Ok(Whole::Moved(file)),
            // Google từ chối theo nhiều kiểu: 403, 400, hoặc 404 cho folder cha mà người dùng không còn thấy
            Err(error) if (item.outside || !item.children.is_empty()) && REFUSED.contains(&error.code) => error,
            Err(error) => return Err(error),
        };
        let reason = AppError::new(ErrorCode::MoveBlocked, refused.detail);
        if item.children.is_empty() {
            return Err(reason);
        }
        // Lần trước bị ngắt giữa chừng thì đã có folder này, chuyển tiếp vào đó thay vì tạo thêm
        let (folder, created) = self.targets.folder(self.client, &item.name, target).await?;
        if created {
            self.created.lock().expect("created lock").push(folder.id.clone());
        }
        Ok(Whole::Refused { folder, reason })
    }

    /// Có những folder Google không cho rút ra: nằm trong folder người khác, hoặc là folder gốc đang đồng bộ
    /// từ máy tính. Các mục bên trong thì vẫn chuyển được, vì folder chứa chúng là của người dùng.
    /// Vì vậy chuyển từng mục sang folder cùng tên ở nơi đến.
    /// None nếu không chuyển được mục nào.
    async fn move_contents(&self, item: &Moving, folder: DriveFile) -> Option<Moved> {
        // Từ đây đếm từng mục bên trong thay cho chính folder
        self.counter.count(|p| p.total += item.children.len() - 1);
        let folder_id = folder.id.clone();
        let mut moved = Moved { files: vec![folder], rebuilt: true, ..Default::default() };
        // Gọi lại relocate: bên trong folder của một máy tính là các folder gốc cũng không rút ra được
        let work: Vec<_> = item.children.iter().map(|child| self.relocate(child, &folder_id)).collect();
        let outcomes: Vec<_> = stream::iter(work).buffered(PARALLEL).collect().await;
        for (child, outcome) in item.children.iter().zip(outcomes) {
            match outcome {
                Ok(inner) => {
                    moved.files.extend(inner.files);
                    moved.failed.extend(inner.failed);
                }
                Err(error) => moved.failed.push((child.id.clone(), error)),
            }
        }
        (moved.files.len() > 1).then_some(moved)
    }

    /// Dọn các folder vừa tạo mà không có gì chuyển vào. Phải đợi mọi mục xong, vì hai mục cùng tên dùng chung một folder.
    async fn clean_up(&self, moved: &[DriveFile]) {
        let created = std::mem::take(&mut *self.created.lock().expect("created lock"));
        for id in created.iter().filter(|id| !moved.iter().any(|file| file.parents.contains(id))) {
            // Không dọn được cũng không mất gì
            let _ = self.client.set_trashed(id, true).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, ResponseTemplate};

    use crate::{
        analysis::{index::{OUTSIDE, ROOT}, testing::*},
        drive::models::DriveFile,
        error::ErrorCode,
        workspace::testing::scanned,
    };

    fn moved(id: &str, parent: &str) -> ResponseTemplate {
        ResponseTemplate::new(200)
            .set_body_json(json!({"id": id, "name": id, "parents": [parent], "size": "5", "quotaBytesUsed": "5"}))
    }

    #[tokio::test]
    async fn moves_files_from_outside_and_reports_failures() {
        let orphan = DriveFile { parents: vec![], ..file("orphan", "", 5) };
        let files = vec![folder("d", "R"), file("shared", "other", 5), orphan, file("locked", "R", 5)];
        let (server, workspace, _dir) = scanned(files).await;
        // Người khác đã chuyển folder chứa file từ lần quét trước, nên phải gỡ đúng folder hiện tại
        for (id, parents) in [("shared", json!(["now"])), ("orphan", json!([]))] {
            Mock::given(method("GET")).and(path(format!("/files/{id}")))
                .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": id, "parents": parents}))).mount(&server).await;
        }
        Mock::given(method("PATCH")).and(path("/files/shared"))
            .and(query_param("addParents", "d")).and(query_param("removeParents", "now"))
            .respond_with(moved("shared", "d")).expect(1).mount(&server).await;
        Mock::given(method("PATCH")).and(path("/files/orphan"))
            .and(query_param("addParents", "d")).and(query_param_is_missing("removeParents"))
            .respond_with(moved("orphan", "d")).expect(1).mount(&server).await;
        Mock::given(method("PATCH")).and(path("/files/locked"))
            .respond_with(ResponseTemplate::new(403)).mount(&server).await;

        let ids = ["shared", "orphan", "locked"].map(String::from);
        let result = workspace.move_to(&ids, "d", |_| ()).await.unwrap();
        assert_eq!(result.succeeded, ["shared", "orphan"]);
        assert_eq!(result.failed[0].error.code, ErrorCode::PermissionDenied);
        workspace.read(|data| {
            assert_eq!((data.index.totals("d").size, data.index.totals(OUTSIDE).size), (10, 0));
            assert_eq!(data.index.totals(ROOT).size, 15);
            Ok(())
        }).unwrap();
    }

    /// Folder "mine" nằm trong folder của người khác và Google không cho rút ra.
    async fn blocked(status: u16, children: Vec<DriveFile>) -> (wiremock::MockServer, crate::workspace::Workspace, tempfile::TempDir) {
        let mut mine = folder("mine", "theirs");
        mine.capabilities.can_move_item_within_drive = false;
        let all = scanned([vec![folder("d", "R"), mine], children].concat()).await;
        Mock::given(method("GET")).and(path("/files/mine"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "mine", "parents": ["theirs"]}))).mount(&all.0).await;
        Mock::given(method("PATCH")).and(path("/files/mine"))
            .respond_with(ResponseTemplate::new(status).set_body_json(json!({"error": {"errors": [{"reason": "insufficientParentPermissions"}]}})))
            .expect(1).mount(&all.0).await;
        holds(&all.0, json!([])).await;
        all
    }

    /// Nội dung có sẵn của mọi folder đích.
    async fn holds(server: &wiremock::MockServer, files: serde_json::Value) {
        Mock::given(method("GET")).and(path("/files"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"files": files}))).mount(server).await;
    }

    fn created() -> Mock {
        let body = json!({"id": "new", "name": "mine", "mimeType": crate::drive::models::FOLDER_MIME, "parents": ["d"]});
        Mock::given(method("POST")).and(path("/files")).respond_with(ResponseTemplate::new(200).set_body_json(body)).expect(1)
    }

    #[tokio::test]
    async fn rebuilds_a_folder_stuck_in_someone_elses_folder() {
        let (server, workspace, _dir) = blocked(400, vec![file("a", "mine", 5), folder("sub", "mine"), file("deep", "sub", 7)]).await;
        created().mount(&server).await;
        Mock::given(method("PATCH")).and(path("/files/a"))
            .and(query_param("addParents", "new")).and(query_param("removeParents", "mine"))
            .respond_with(moved("a", "new")).expect(1).mount(&server).await;
        let sub = json!({"id": "sub", "name": "sub", "mimeType": crate::drive::models::FOLDER_MIME, "parents": ["new"]});
        Mock::given(method("PATCH")).and(path("/files/sub")).respond_with(ResponseTemplate::new(200).set_body_json(sub)).expect(1).mount(&server).await;

        let result = workspace.move_to(&["mine".into()], "d", |_| ()).await.unwrap();
        assert_eq!((result.succeeded, result.left_behind, result.failed.len()), (vec!["mine".to_string()], vec!["mine".to_string()], 0));
        workspace.read(|data| {
            // File "deep" đi theo folder con, không phải chuyển riêng
            assert_eq!((data.index.totals("new").size, data.index.totals("mine").size, data.index.totals(OUTSIDE).size), (12, 0, 0));
            Ok(())
        }).unwrap();
    }

    /// Mục "Máy tính" trên Drive: folder máy tính không có cha, các folder ngay bên trong không rút ra được.
    #[tokio::test]
    async fn moves_the_contents_of_folders_synced_from_a_computer() {
        let computer = DriveFile { parents: vec![], ..folder("pc", "") };
        for (chosen, made) in [("synced", vec!["synced"]), ("pc", vec!["pc", "synced"])] {
            let files = vec![folder("d", "R"), computer.clone(), folder("synced", "pc"), file("a", "synced", 5), file("b", "synced", 1)];
            let (server, workspace, _dir) = scanned(files).await;
            Mock::given(method("GET")).and(path("/files/pc"))
                .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "pc"}))).mount(&server).await;
            holds(&server, json!([])).await;
            for id in ["pc", "synced", "b"] {
                Mock::given(method("PATCH")).and(path(format!("/files/{id}"))).respond_with(ResponseTemplate::new(400)).mount(&server).await;
            }
            let mut parent = "d".to_string();
            for name in &made {
                let id = format!("new-{name}");
                let body = json!({"id": id, "name": name, "mimeType": crate::drive::models::FOLDER_MIME, "parents": [parent]});
                Mock::given(method("POST")).and(path("/files")).and(body_partial_json(json!({"name": name, "parents": [parent]})))
                    .respond_with(ResponseTemplate::new(200).set_body_json(body)).expect(1).mount(&server).await;
                parent = id;
            }
            Mock::given(method("PATCH")).and(path("/files/a")).and(query_param("removeParents", "synced"))
                .and(query_param("addParents", "new-synced")).respond_with(moved("a", "new-synced")).expect(1).mount(&server).await;

            let seen = std::sync::Mutex::new(vec![]);
            let result = workspace.move_to(&[chosen.into()], "d", |p| seen.lock().unwrap().push((p.done, p.failed, p.total))).await.unwrap();
            // Có thêm file "b" không chuyển được; folder dựng lại không được đếm là một mục
            let seen = seen.into_inner().unwrap();
            assert_eq!((seen[0], *seen.last().unwrap()), ((0, 0, 1), (1, 1, 2)));
            assert_eq!((result.succeeded.len(), result.failed[0].id.as_str()), (0, "b"));
            workspace.read(|data| {
                assert_eq!((data.index.totals("d").size, data.index.totals("pc").size), (5, 1));
                Ok(())
            }).unwrap();
        }
    }

    #[tokio::test]
    async fn leaves_nothing_behind_when_the_contents_cannot_move_either() {
        let (server, workspace, _dir) = blocked(403, vec![file("a", "mine", 5)]).await;
        created().mount(&server).await;
        Mock::given(method("PATCH")).and(path("/files/a")).respond_with(ResponseTemplate::new(403)).mount(&server).await;
        Mock::given(method("PATCH")).and(path("/files/new")).and(body_json(json!({"trashed": true})))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "new"}))).expect(1).mount(&server).await;
        let result = workspace.move_to(&["mine".into()], "d", |_| ()).await.unwrap();
        assert_eq!((result.succeeded.len(), result.left_behind.len()), (0, 0));
        assert_eq!((result.failed[0].id.as_str(), result.failed[0].error.code), ("mine", ErrorCode::MoveBlocked));
        assert!(workspace.log().unwrap()[0].error.detail.contains("insufficientParentPermissions"));
    }

    /// Lần chuyển trước bị ngắt nên ở nơi đến đã có folder "synced".
    #[tokio::test]
    async fn moving_again_continues_in_the_folder_made_last_time() {
        for (status, succeeded) in [(200, true), (403, false)] {
            let computer = DriveFile { parents: vec![], ..folder("pc", "") };
            let made = DriveFile { id: "made".into(), ..folder("synced", "d") };
            let (server, workspace, _dir) = scanned(vec![folder("d", "R"), computer, folder("synced", "pc"), file("a", "synced", 5), made]).await;
            holds(&server, json!([{"id": "made", "name": "synced", "mimeType": crate::drive::models::FOLDER_MIME, "parents": ["d"]}])).await;
            Mock::given(method("PATCH")).and(path("/files/synced")).respond_with(ResponseTemplate::new(400)).mount(&server).await;
            let answer = if succeeded { moved("a", "made") } else { ResponseTemplate::new(status) };
            Mock::given(method("PATCH")).and(path("/files/a")).and(query_param("addParents", "made")).respond_with(answer).expect(1).mount(&server).await;
            Mock::given(method("POST")).and(path("/files")).respond_with(ResponseTemplate::new(500)).expect(0).mount(&server).await;
            // Folder có sẵn không bao giờ bị dọn, kể cả khi không chuyển được gì
            Mock::given(method("PATCH")).and(path("/files/made")).respond_with(ResponseTemplate::new(500)).expect(0).mount(&server).await;
            let result = workspace.move_to(&["synced".into()], "d", |_| ()).await.unwrap();
            assert_eq!(result.succeeded.len(), usize::from(succeeded));
        }
    }

    #[tokio::test]
    async fn creates_a_folder_once_per_name() {
        let (server, workspace, _dir) = scanned(vec![folder("d", "R")]).await;
        let body = |id: &str, name: &str| json!({"id": id, "name": name, "mimeType": crate::drive::models::FOLDER_MIME, "parents": ["d"]});
        holds(&server, json!([body("old", "Cũ")])).await;
        Mock::given(method("POST")).and(path("/files")).and(body_partial_json(json!({"name": "Mới", "parents": ["d"]})))
            .respond_with(ResponseTemplate::new(200).set_body_json(body("new", "Mới"))).expect(1).mount(&server).await;
        assert_eq!(workspace.create_folder("d", " Mới ").await.unwrap().id, "new");
        assert_eq!(workspace.create_folder("d", "Cũ").await.unwrap().id, "old");
        assert!(workspace.create_folder("d", "  ").await.is_err() && workspace.create_folder(OUTSIDE, "x").await.is_err());
        assert!(workspace.read(|data| Ok(data.index.destination("new").is_some())).unwrap());
    }

    #[tokio::test]
    async fn an_empty_stuck_folder_is_only_reported() {
        let (_server, workspace, _dir) = blocked(400, vec![]).await;
        assert_eq!(workspace.move_to(&["mine".into()], "d", |_| ()).await.unwrap().failed[0].error.code, ErrorCode::MoveBlocked);
    }

    #[tokio::test]
    async fn the_app_stays_open_only_while_working() {
        let (server, workspace, _dir) = scanned(vec![folder("d", "R"), file("a", "R", 5)]).await;
        Mock::given(method("PATCH")).and(path("/files/a"))
            .respond_with(moved("a", "d").set_delay(std::time::Duration::from_millis(200))).mount(&server).await;
        let ids = ["a".to_string()];
        let watch = async {
            tokio::time::sleep(std::time::Duration::from_millis(50)).await;
            workspace.is_working()
        };
        let (result, during) = tokio::join!(workspace.move_to(&ids, "d", |_| ()), watch);
        assert!(result.is_ok() && during && !workspace.is_working());
        // Lỗi ngay từ đầu cũng phải mở khoá
        assert!(workspace.move_to(&["missing".into()], "d", |_| ()).await.is_err());
        assert!(!workspace.is_working());
    }

    #[tokio::test]
    async fn moving_to_root_uses_the_real_folder_id() {
        let (server, workspace, _dir) = scanned(vec![folder("d", "R"), file("a", "d", 5)]).await;
        Mock::given(method("PATCH")).and(query_param("addParents", "R"))
            .respond_with(moved("a", "R")).expect(1).mount(&server).await;
        assert_eq!(workspace.move_to(&["a".into()], ROOT, |_| ()).await.unwrap().succeeded, ["a"]);
    }
}
