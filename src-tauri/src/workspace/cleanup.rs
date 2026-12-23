use std::collections::HashSet;

use futures::{stream, StreamExt};

use super::{progress::{Counter, WorkGuard}, Workspace};
use crate::{
    analysis::selection,
    drive::{client::DriveClient, models::DriveFile},
    dto::{BatchProgress, BatchResult, DuplicateSelection, FailedItem, LogAction},
    error::{AppError, ErrorCode, Result},
};

pub(super) const PARALLEL: usize = 4;

impl Workspace {
    pub async fn trash(&self, ids: &[String], on_progress: impl Fn(BatchProgress) + Send + Sync) -> Result<BatchResult> {
        let _working = WorkGuard::new(&self.working);
        let _busy = self.busy.lock().await;
        let ids = self.read(|data| {
            // Việc xoá trước đó trong hàng đợi có thể đã xoá mục này rồi
            let left: Vec<_> = ids.iter().filter(|id| !data.index.get(id).is_some_and(|f| f.trashed)).cloned().collect();
            selection::to_trash(&data.index, &left)
        })?;
        Ok(self.logged(LogAction::Trash, self.change_trashed(ids, true, &on_progress).await?))
    }

    /// Xoá bản cũ, sau khi hỏi lại Drive rằng nội dung các bản chưa đổi từ lúc quét.
    pub async fn trash_duplicates(
        &self,
        selections: &[DuplicateSelection],
        on_progress: impl Fn(BatchProgress) + Send + Sync,
    ) -> Result<BatchResult> {
        let _working = WorkGuard::new(&self.working);
        let _busy = self.busy.lock().await;
        self.read(|data| {
            selection::check_duplicates(&data.index, selections)?;
            let ids: Vec<_> = selections.iter().flat_map(|s| s.trash_ids.clone()).collect();
            selection::to_trash(&data.index, &ids)
        })?;
        let client = self.client()?;
        let counter = Counter::new(selections.iter().map(|s| s.trash_ids.len()).sum(), &on_progress);
        let outcomes: Vec<_> = stream::iter(selections.to_vec())
            .map(|selection| {
                let (client, counter) = (&client, &counter);
                async move { self.trash_verified(client, counter, selection).await }
            })
            .buffered(PARALLEL)
            .collect()
            .await;
        Ok(self.logged(LogAction::Trash, self.apply_trashed(outcomes.into_iter().flatten(), true)))
    }

    /// Kiểm tra rồi xoá ngay các bản cũ của một nhóm trùng.
    async fn trash_verified(&self, client: &DriveClient, counter: &Counter<'_>, selection: DuplicateSelection) -> Vec<Outcome> {
        match self.verify(client, &selection).await {
            Ok((unchanged, changed)) => {
                let mut outcomes: Vec<Outcome> = changed.into_iter().map(|(id, error)| (id, Err(error))).collect();
                outcomes.iter().for_each(|_| counter.finished(false));
                for id in unchanged {
                    let outcome = client.set_trashed(&id, true).await;
                    counter.finished(outcome.is_ok());
                    outcomes.push((id, outcome));
                }
                outcomes
            }
            Err(error) => {
                selection.trash_ids.iter().for_each(|_| counter.finished(false));
                selection.trash_ids.into_iter().map(|id| (id, Err(error.clone()))).collect()
            }
        }
    }

    pub async fn restore(&self, ids: &[String], on_progress: impl Fn(BatchProgress) + Send + Sync) -> Result<BatchResult> {
        let _working = WorkGuard::new(&self.working);
        let _busy = self.busy.lock().await;
        let ids = self.read(|data| {
            let roots: HashSet<&str> = data.index.trash_roots().map(|f| f.id.as_str()).collect();
            let mut seen = HashSet::new();
            let ids: Vec<_> = ids.iter().filter(|id| seen.insert(*id)).cloned().collect();
            if ids.iter().all(|id| roots.contains(id.as_str())) {
                Ok(ids)
            } else {
                Err(AppError::new(ErrorCode::InvalidSelection, "mục không nằm trong thùng rác"))
            }
        })?;
        Ok(self.logged(LogAction::Restore, self.change_trashed(ids, false, &on_progress).await?))
    }

    pub async fn empty_trash(&self) -> Result<()> {
        let _working = WorkGuard::new(&self.working);
        let _busy = self.busy.lock().await;
        self.client()?.empty_trash().await?;
        self.change(|data| data.trash_emptied());
        Ok(())
    }

    async fn change_trashed(
        &self,
        ids: Vec<String>,
        trashed: bool,
        on_progress: &(dyn Fn(BatchProgress) + Send + Sync),
    ) -> Result<BatchResult> {
        let client = self.client()?;
        let counter = Counter::new(ids.len(), on_progress);
        let outcomes: Vec<_> = stream::iter(ids)
            .map(|id| {
                let (client, counter) = (&client, &counter);
                async move {
                    let outcome = client.set_trashed(&id, trashed).await;
                    counter.finished(outcome.is_ok());
                    (id, outcome)
                }
            })
            .buffered(PARALLEL)
            .collect()
            .await;
        Ok(self.apply_trashed(outcomes, trashed))
    }

    /// Đưa các mục đã đổi vào kết quả quét.
    fn apply_trashed(&self, outcomes: impl IntoIterator<Item = Outcome>, trashed: bool) -> BatchResult {
        let mut result = BatchResult::default();
        for (id, outcome) in outcomes {
            match outcome {
                Ok(()) => result.succeeded.push(id),
                Err(error) => result.failed.push(self.failure(id, error)),
            }
        }
        self.change(|data| {
            if trashed {
                data.trashed(&result.succeeded)
            } else {
                data.restored(&result.succeeded)
            }
        });
        result
    }

    /// Lỗi nếu bản giữ lại đã đổi; ngược lại tách bản cũ còn nguyên và bản đã bị sửa.
    async fn verify(&self, client: &DriveClient, selection: &DuplicateSelection) -> Result<Verified> {
        let expected = self.read(|data| {
            data.index
                .get(&selection.keep_id)
                .and_then(|f| f.content_key())
                .map(|(md5, size)| (md5.to_owned(), size))
                .ok_or_else(changed)
        })?;
        let same = |file: &DriveFile| {
            !file.trashed && file.content_key().is_some_and(|(md5, size)| md5 == expected.0 && size == expected.1)
        };
        let keeper = client.get(&selection.keep_id).await.map_err(|error| match error.code {
            ErrorCode::NotFound => changed(),
            _ => error,
        })?;
        if !same(&keeper) {
            return Err(changed());
        }
        let (mut unchanged, mut skipped) = (Vec::new(), Vec::new());
        for id in &selection.trash_ids {
            match client.get(id).await {
                Ok(file) if same(&file) => unchanged.push(id.clone()),
                Ok(_) => skipped.push((id.clone(), changed())),
                Err(error) => skipped.push((id.clone(), error)),
            }
        }
        Ok((unchanged, skipped))
    }

    pub(super) fn failure(&self, id: String, error: AppError) -> FailedItem {
        let name = self
            .read(|data| Ok(data.index.get(&id).map(|f| f.name.clone()).unwrap_or_default()))
            .unwrap_or_default();
        FailedItem { id, name, error }
    }
}

/// Kết quả của từng mục
type Outcome = (String, Result<()>);
type Verified = (Vec<String>, Vec<(String, AppError)>);

fn changed() -> AppError {
    AppError::new(ErrorCode::KeepFileChanged, "nội dung đã đổi từ lần quét trước")
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::{analysis::testing::*, workspace::testing::scanned};

    async fn on(server: &MockServer, verb: &str, id: &str, response: ResponseTemplate) {
        Mock::given(method(verb)).and(path(format!("/files/{id}"))).respond_with(response).mount(server).await;
    }

    fn ok() -> ResponseTemplate {
        ResponseTemplate::new(200).set_body_json(json!({"id": "x"}))
    }

    fn content(md5: &str) -> ResponseTemplate {
        ResponseTemplate::new(200).set_body_json(json!({"id": "x", "md5Checksum": md5, "size": "10"}))
    }

    async fn patched(server: &MockServer) -> usize {
        server.received_requests().await.unwrap().iter().filter(|r| r.method.as_str() == "PATCH").count()
    }

    fn select(keep: &str, trash: &str) -> Vec<DuplicateSelection> {
        vec![DuplicateSelection { keep_id: keep.into(), trash_ids: vec![trash.into()] }]
    }

    #[tokio::test]
    async fn partial_failure_updates_only_successes_and_can_be_undone() {
        let (server, workspace, _dir) = scanned(vec![file("a", "R", 10), file("b", "R", 5)]).await;
        on(&server, "PATCH", "a", ok()).await;
        on(&server, "PATCH", "b", ResponseTemplate::new(403)).await;
        let seen = std::sync::Mutex::new(vec![]);
        let result = workspace.trash(&["a".into(), "b".into()], |p| seen.lock().unwrap().push((p.done, p.failed, p.total))).await.unwrap();
        let seen = seen.into_inner().unwrap();
        assert_eq!((seen.len(), seen[0], seen[2]), (3, (0, 0, 2), (1, 1, 2)));
        // Hai lần xoá cùng một mục trong hàng đợi thì lần sau không báo lỗi
        assert!(workspace.trash(&["a".into()], |_| ()).await.unwrap().failed.is_empty());
        assert_eq!(result.succeeded, ["a"]);
        assert_eq!(result.failed[0].error.code, ErrorCode::PermissionDenied);
        let overview = workspace.read(|d| Ok(d.overview())).unwrap();
        assert_eq!((overview.files_size, overview.quota.trash_usage), (5, 10));

        workspace.restore(&["a".into()], |_| ()).await.unwrap();
        let overview = workspace.read(|d| Ok(d.overview())).unwrap();
        assert_eq!((overview.files_size, overview.quota.trash_usage), (15, 0));
        assert!(workspace.restore(&["a".into()], |_| ()).await.is_err());
    }

    #[tokio::test]
    async fn trashes_old_copy_when_contents_still_match() {
        let (server, workspace, _dir) = scanned(vec![copy("new", "m", 10, "2"), copy("old", "m", 10, "1")]).await;
        on(&server, "GET", "new", content("m")).await;
        on(&server, "GET", "old", content("m")).await;
        on(&server, "PATCH", "old", ok()).await;
        let result = workspace.trash_duplicates(&select("new", "old"), |_| ()).await.unwrap();
        assert_eq!(result.succeeded, ["old"]);
        assert_eq!(workspace.read(|d| Ok(d.overview().duplicate_groups)).unwrap(), 0);
    }

    #[tokio::test]
    async fn keeps_everything_when_keeper_changed_or_disappeared() {
        for keeper in [content("edited"), ResponseTemplate::new(404)] {
            let (server, workspace, _dir) = scanned(vec![copy("new", "m", 10, "2"), copy("old", "m", 10, "1")]).await;
            on(&server, "GET", "new", keeper).await;
            let result = workspace.trash_duplicates(&select("new", "old"), |_| ()).await.unwrap();
            assert!(result.succeeded.is_empty());
            assert_eq!(result.failed[0].error.code, ErrorCode::KeepFileChanged);
            assert_eq!(patched(&server).await, 0);
        }
    }

    #[tokio::test]
    async fn skips_old_copy_edited_since_scan() {
        let (server, workspace, _dir) = scanned(vec![copy("new", "m", 10, "2"), copy("old", "m", 10, "1")]).await;
        on(&server, "GET", "new", content("m")).await;
        on(&server, "GET", "old", content("edited")).await;
        let result = workspace.trash_duplicates(&select("new", "old"), |_| ()).await.unwrap();
        assert_eq!(result.failed.len(), 1);
        assert_eq!(patched(&server).await, 0);
    }

    #[tokio::test]
    async fn emptying_trash_frees_quota() {
        let (server, workspace, _dir) = scanned(vec![file("a", "R", 10)]).await;
        on(&server, "PATCH", "a", ok()).await;
        on(&server, "DELETE", "trash", ResponseTemplate::new(204)).await;
        workspace.trash(&["a".into()], |_| ()).await.unwrap();
        workspace.empty_trash().await.unwrap();
        let overview = workspace.read(|d| Ok(d.overview())).unwrap();
        assert_eq!((overview.quota.usage, overview.quota.drive_usage, overview.trash_count), (90, 70, 0));
    }
}
