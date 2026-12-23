//! Gộp các folder cùng tên thành một.
use std::collections::HashSet;

use futures::{stream, StreamExt, TryStreamExt};

use super::{cleanup::PARALLEL, progress::{Counter, WorkGuard}, Workspace};
use crate::{
    analysis::merging::{self, Copy, Move},
    drive::{client::DriveClient, models::DriveFile},
    dto::{BatchProgress, BatchResult, LogAction, MergePreview, MergeTarget},
    error::{AppError, ErrorCode, Result},
};

impl Workspace {
    pub fn preview_merge(&self, targets: &[MergeTarget]) -> Result<MergePreview> {
        self.read(|data| merging::preview(&data.index, targets))
    }

    /// Kết quả thành công là id các folder đã gộp và đưa vào thùng rác.
    pub async fn merge_folders(
        &self,
        targets: &[MergeTarget],
        on_progress: impl Fn(BatchProgress) + Send + Sync,
    ) -> Result<BatchResult> {
        let _working = WorkGuard::new(&self.working);
        let _busy = self.busy.lock().await;
        let plan = self.read(|data| merging::plan(&data.index, targets))?;
        let client = self.client()?;
        let counter = Counter::new(plan.steps(), &on_progress);
        let merger = Merger { client: &client, counter };
        // Nơi gộp vào đã bị xoá thì mọi thứ sẽ theo vào thùng rác, nên phải hỏi lại trước khi chuyển
        stream::iter(plan.groups).map(|group| merger.is_live(group.keep)).buffered(PARALLEL).try_collect::<()>().await?;

        let mut done = Done::default();
        let moved: Vec<_> = stream::iter(plan.moves)
            .map(|item| merger.move_item(item))
            .buffered(PARALLEL)
            .collect()
            .await;
        for (id, outcome) in moved {
            done.moved(&id, outcome);
        }
        let copies: Vec<_> = stream::iter(plan.copies)
            .map(|copy| merger.drop_copy(copy))
            .buffered(PARALLEL)
            .collect()
            .await;
        for (id, outcome) in copies {
            match outcome {
                Ok(None) => done.copies.push(id),
                Ok(Some(file)) => done.moved(&id, Ok(file)),
                Err(error) => done.moved(&id, Err(error)),
            }
        }
        // Folder trong cùng trước, vì folder ngoài chỉ trống khi folder trong đã đi
        for level in plan.emptied.into_iter().rev() {
            let gone = done.gone();
            let removed: Vec<_> = stream::iter(level)
                .map(|id| merger.remove_emptied(id, &gone, &done.stuck))
                .buffered(PARALLEL)
                .collect()
                .await;
            for (id, outcome) in removed {
                match outcome {
                    Ok(true) => done.folders.push(id),
                    Ok(false) => { done.stuck.insert(id); }
                    Err(error) => done.moved(&id, Err(error)),
                }
            }
        }
        let Done { files, copies, folders, failed, .. } = done;
        let failed = failed.into_iter().map(|(id, error)| self.failure(id, error)).collect();
        self.change(|data| {
            data.index.update(files);
            // Bản thừa trước, để folder trống không bị tính dung lượng lần nữa
            data.trashed(&copies);
            data.trashed(&folders);
        });
        Ok(self.logged(LogAction::Merge, BatchResult { succeeded: folders, failed, ..Default::default() }))
    }
}

#[derive(Default)]
struct Done {
    files: Vec<DriveFile>,
    copies: Vec<String>,
    folders: Vec<String>,
    failed: Vec<(String, AppError)>,
    /// Các mục còn nằm lại, đã báo lỗi hoặc do mục bên trong còn nằm lại
    stuck: HashSet<String>,
}

impl Done {
    fn moved(&mut self, id: &str, outcome: Result<DriveFile>) {
        match outcome {
            Ok(file) => self.files.push(file),
            Err(error) => {
                self.stuck.insert(id.into());
                self.failed.push((id.into(), error));
            }
        }
    }

    fn gone(&self) -> HashSet<String> {
        self.files.iter().map(|f| &f.id).chain(&self.copies).chain(&self.folders).cloned().collect()
    }
}

struct Merger<'a> {
    client: &'a DriveClient,
    counter: Counter<'a>,
}

impl Merger<'_> {
    async fn move_item(&self, item: Move) -> (String, Result<DriveFile>) {
        let outcome = self.client.set_parent(&item.id, &item.target, &item.parents).await;
        self.counter.finished(outcome.is_ok());
        (item.id, outcome)
    }

    async fn is_live(&self, id: String) -> Result<()> {
        if self.client.get(&id).await?.trashed {
            return Err(AppError::new(ErrorCode::NotFound, "folder được giữ đang ở trong thùng rác"));
        }
        Ok(())
    }

    /// Xoá bản thừa sau khi hỏi lại Drive rằng hai file vẫn giống hệt. Đã khác thì chuyển sang như file thường.
    /// None nếu đã xoá.
    async fn drop_copy(&self, copy: Copy) -> (String, Result<Option<DriveFile>>) {
        let outcome = self.trash_or_move(&copy).await;
        self.counter.finished(outcome.is_ok());
        (copy.item.id, outcome)
    }

    async fn trash_or_move(&self, Copy { keeper, item }: &Copy) -> Result<Option<DriveFile>> {
        let copy = self.client.get(&item.id).await?;
        let same = match self.client.get(keeper).await {
            Ok(kept) => !kept.trashed && kept.content_key().is_some() && kept.content_key() == copy.content_key(),
            Err(error) if error.code == ErrorCode::NotFound => false,
            Err(error) => return Err(error),
        };
        if same {
            return self.client.set_trashed(&item.id, true).await.map(|()| None);
        }
        let Move { id, parents, target } = item;
        self.client.set_parent(id, target, parents).await.map(Some)
    }

    /// Chỉ xoá khi Drive xác nhận bên trong không còn gì, kể cả file của người khác hay file vừa thêm.
    /// false nếu còn các mục đã báo lỗi từ trước.
    async fn remove_emptied(&self, id: String, gone: &HashSet<String>, stuck: &HashSet<String>) -> (String, Result<bool>) {
        let outcome = async {
            let mut left = self.client.child_ids(&id).await?;
            // Danh sách của Drive cập nhật chậm nên có thể vẫn còn mục vừa chuyển đi
            left.retain(|id| !gone.contains(id));
            if left.is_empty() {
                return self.client.set_trashed(&id, true).await.map(|()| true);
            }
            if left.iter().all(|id| stuck.contains(id)) {
                return Ok(false);
            }
            Err(AppError::new(ErrorCode::FolderNotEmpty, "folder cũ còn mục khác"))
        }
        .await;
        self.counter.finished(matches!(outcome, Ok(true)));
        (id, outcome)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use crate::{analysis::testing::*, drive::models::DriveFile, dto::MergeTarget, error::ErrorCode, workspace::{testing::scanned, Workspace}};

    fn target(id: &str) -> MergeTarget {
        MergeTarget { folder_ids: vec![id.into()], keep_id: None }
    }

    async fn answer(server: &MockServer, verb: &str, id: &str, body: Value) {
        Mock::given(method(verb)).and(path(format!("/files/{id}"))).respond_with(ResponseTemplate::new(200).set_body_json(body)).mount(server).await;
    }

    async fn lists(server: &MockServer, folder: &str, ids: &[&str]) {
        let files: Vec<_> = ids.iter().map(|id| json!({"id": id})).collect();
        Mock::given(method("GET")).and(path("/files")).and(query_param_contains("q", format!("'{folder}' in parents")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"files": files}))).mount(server).await;
    }

    async fn trashes(server: &MockServer, id: &str, times: u64) {
        Mock::given(method("PATCH")).and(path(format!("/files/{id}"))).and(body_json(json!({"trashed": true})))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": id}))).expect(times).mount(server).await;
    }

    /// "a" và "b" cùng tên; "a" có hai mục nên được giữ. "copy" giống hệt "one".
    async fn pair() -> (MockServer, Workspace, tempfile::TempDir) {
        let named = |name: &str, f: DriveFile| DriveFile { name: name.into(), ..f };
        let content = |f: DriveFile| DriveFile { md5_checksum: Some("m".into()), ..named("1.jpg", f) };
        let all = scanned(vec![
            named("x", folder("a", "R")), named("x", folder("b", "R")),
            content(file("one", "a", 5)), file("two", "a", 1), content(file("copy", "b", 5)), file("new", "b", 7),
        ]).await;
        answer(&all.0, "GET", "one", json!({"id": "one", "md5Checksum": "m", "size": "5"})).await;
        all
    }

    fn arrives(id: &str) -> Mock {
        Mock::given(method("PATCH")).and(path(format!("/files/{id}"))).and(query_param("addParents", "a")).and(query_param("removeParents", "b"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": id, "name": id, "parents": ["a"], "size": "7", "quotaBytesUsed": "7"})))
            .expect(1)
    }

    #[tokio::test]
    async fn moves_the_contents_then_trashes_the_empty_folder() {
        for (md5, trashed) in [("m", 1), ("khác", 0)] {
            let (server, workspace, _dir) = pair().await;
            answer(&server, "GET", "a", json!({"id": "a"})).await;
            answer(&server, "GET", "copy", json!({"id": "copy", "md5Checksum": md5, "size": "5"})).await;
            // Danh sách của Drive còn mục vừa chuyển đi
            lists(&server, "b", &["new"]).await;
            arrives("new").mount(&server).await;
            trashes(&server, "copy", trashed).await;
            trashes(&server, "b", 1).await;
            if trashed == 0 {
                arrives("copy").mount(&server).await;
            }
            let last = std::sync::Mutex::new((0, 0, 0));
            let result = workspace.merge_folders(&[target("b")], |p| *last.lock().unwrap() = (p.done, p.failed, p.total)).await.unwrap();
            assert_eq!((result.succeeded, result.failed.len()), (vec!["b".to_string()], 0));
            assert_eq!(*last.lock().unwrap(), (3, 0, 3));
            assert_eq!(workspace.preview_merge(&[target("a")]).unwrap().group_count, 0);
            workspace.read(|data| {
                assert_eq!(data.quota.trash_usage, 5 * trashed);
                Ok(())
            }).unwrap();
        }
    }

    #[tokio::test]
    async fn keeps_a_folder_that_is_not_empty() {
        // Một mục không chuyển được, hoặc bên trong có file của người khác
        for (status, left, code) in [(403, "new", ErrorCode::PermissionDenied), (200, "theirs", ErrorCode::FolderNotEmpty)] {
            let (server, workspace, _dir) = pair().await;
            answer(&server, "GET", "a", json!({"id": "a"})).await;
            answer(&server, "GET", "copy", json!({"id": "copy", "md5Checksum": "m", "size": "5"})).await;
            lists(&server, "b", &[left]).await;
            trashes(&server, "copy", 1).await;
            trashes(&server, "b", 0).await;
            Mock::given(method("PATCH")).and(path("/files/new"))
                .respond_with(ResponseTemplate::new(status).set_body_json(json!({"id": "new", "parents": ["a"]}))).mount(&server).await;
            let result = workspace.merge_folders(&[target("a")], |_| ()).await.unwrap();
            assert_eq!((result.succeeded.len(), result.failed.len(), result.failed[0].error.code), (0, 1, code));
        }
    }

    #[tokio::test]
    async fn touches_nothing_when_the_kept_folder_is_in_the_trash() {
        let (server, workspace, _dir) = pair().await;
        answer(&server, "GET", "a", json!({"id": "a", "trashed": true})).await;
        Mock::given(method("PATCH")).respond_with(ResponseTemplate::new(500)).expect(0).mount(&server).await;
        assert_eq!(workspace.merge_folders(&[target("a")], |_| ()).await.unwrap_err().code, ErrorCode::NotFound);
    }
}
