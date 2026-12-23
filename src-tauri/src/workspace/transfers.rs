//! Hàng đợi tải xuống và tải lên, chạy nền độc lập với quét và xoá.
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU32, AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};

use futures::{stream, StreamExt};
use tokio::{sync::{watch, Semaphore}, task::AbortHandle};

use super::{cancel::CancelSlot, merge::{Merged, Targets}, Workspace};
use crate::{
    analysis::selection,
    drive::models::DriveFile,
    dto::{ConflictPolicy, FailedItem, Transfer, TransferDirection, TransferState, UploadDraft},
    error::{AppError, ErrorCode, Result},
    transfer::{export, local, names},
};

const PARALLEL: usize = 6;
const REPORT_EVERY: Duration = Duration::from_millis(200);
const MAX_LISTED_FAILURES: usize = 100;

pub struct Transfers {
    jobs: Mutex<Vec<Job>>,
    draft: Mutex<Option<(u32, Vec<PathBuf>)>>,
    next_id: AtomicU32,
    slots: Semaphore,
    changed: watch::Sender<()>,
    watching: CancelSlot,
    /// Đang mở hộp thoại chọn file của hệ thống
    picking: tokio::sync::Mutex<()>,
    /// Hai lần bấm sát nhau phải được xét lần lượt, để lần sau thấy việc của lần trước
    adding: Mutex<()>,
    targets: Targets,
}

impl Default for Transfers {
    fn default() -> Self {
        Self {
            jobs: Mutex::default(),
            draft: Mutex::default(),
            next_id: AtomicU32::new(1),
            slots: Semaphore::new(PARALLEL),
            changed: watch::Sender::new(()),
            watching: CancelSlot::default(),
            picking: Default::default(),
            adding: Mutex::default(),
            targets: Targets::default(),
        }
    }
}

struct Job {
    info: Transfer,
    /// Dùng để nhận ra yêu cầu trùng
    origin: Plan,
    /// Việc gốc, còn giữ cho đến khi tách xong thành từng file
    plan: Option<Plan>,
    /// Các file chưa xong; thử lại thì chỉ chạy phần này
    steps: Vec<Step>,
    uploaded: Vec<DriveFile>,
    /// Nơi mở ra khi người dùng muốn xem file đã tải
    saved_at: Option<PathBuf>,
    abort: Option<AbortHandle>,
}

#[derive(Clone, PartialEq)]
enum Plan {
    /// version là thời điểm sửa của file; None với folder vì không biết bên trong có đổi không
    Download { id: String, folder: PathBuf, version: Option<String> },
    Upload { path: PathBuf, parent: String, policy: ConflictPolicy },
}

#[derive(Clone)]
struct Step {
    key: usize,
    name: String,
    size: u64,
    work: Work,
}

#[derive(Clone)]
enum Work {
    Download { id: String, mime: String, folder: PathBuf },
    Upload { path: PathBuf, parent: String, policy: ConflictPolicy },
}

enum Finished {
    Saved(PathBuf),
    Uploaded(Box<Merged>),
}

impl Transfers {
    fn update<T>(&self, id: u32, update: impl FnOnce(&mut Job) -> T) -> Option<T> {
        let mut jobs = self.jobs.lock().expect("jobs lock");
        let result = jobs.iter_mut().find(|job| job.info.id == id).map(update);
        self.changed.send_replace(());
        result
    }

    fn snapshot(&self) -> Vec<Transfer> {
        self.jobs.lock().expect("jobs lock").iter().map(|job| job.info.clone()).collect()
    }
}

impl Job {
    fn is_active(&self) -> bool {
        matches!(self.info.state, TransferState::Waiting | TransferState::Running)
    }

    fn is_downloading(&self, wanted: &str) -> bool {
        self.is_active() && matches!(&self.origin, Plan::Download { id, .. } if id == wanted)
    }

    /// File đã tải vẫn còn trên máy và chưa đổi trên Drive
    fn is_up_to_date(&self) -> bool {
        self.info.state == TransferState::Done
            && matches!(&self.origin, Plan::Download { version: Some(_), .. })
            && self.saved_at.as_ref().is_some_and(|path| path.exists())
    }
}

impl Workspace {
    /// None khi một hộp thoại chọn file khác đang mở.
    pub fn begin_pick(&self) -> Option<tokio::sync::MutexGuard<'_, ()>> {
        self.transfers.picking.try_lock().ok()
    }

    fn is_downloading(&self, id: &str) -> bool {
        self.transfers.jobs.lock().expect("jobs lock").iter().any(|job| job.is_downloading(id))
    }

    /// Trả về số mục được bỏ qua vì đang tải hoặc đã tải rồi.
    pub fn download(self: &Arc<Self>, ids: &[String], folder: &Path) -> Result<usize> {
        let _adding = self.transfers.adding.lock().expect("adding lock");
        self.client()?;
        let items = self.read(|data| {
            let ids = selection::to_download(&data.index, ids)?;
            Ok(ids.iter().filter_map(|id| data.index.get(id)).map(|f| data.index.item(f)).collect::<Vec<_>>())
        })?;
        let mut skipped = 0;
        for item in items {
            if self.is_downloading(&item.id) {
                skipped += 1;
                continue;
            }
            let version = item.modified_time.filter(|_| !item.is_folder);
            let plan = Plan::Download { id: item.id, folder: folder.to_owned(), version };
            skipped += usize::from(!self.enqueue(TransferDirection::Download, item.name, item.is_folder, plan));
        }
        Ok(skipped)
    }

    /// Ghi nhớ file vừa chọn hoặc kéo thả, chờ người dùng chọn folder đích.
    pub fn draft_upload(&self, paths: Vec<PathBuf>) -> UploadDraft {
        let id = self.transfers.next_id.fetch_add(1, Ordering::Relaxed);
        let names = paths.iter().map(|path| local::name(path)).collect();
        *self.transfers.draft.lock().expect("draft lock") = Some((id, paths));
        UploadDraft { id, names }
    }

    pub fn upload(self: &Arc<Self>, draft_id: u32, folder_id: &str, policy: ConflictPolicy) -> Result<()> {
        self.client()?;
        let parent = self.read(|data| {
            let folder = data.index.destination(folder_id).map(str::to_owned);
            folder.ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy folder đích"))
        })?;
        let draft = self.transfers.draft.lock().expect("draft lock").take_if(|(id, _)| *id == draft_id);
        let (_, paths) = draft.ok_or_else(|| AppError::new(ErrorCode::InvalidSelection, "lựa chọn file đã cũ"))?;
        self.refresh_targets();
        for path in paths {
            let (name, is_folder) = (local::name(&path), path.is_dir());
            self.enqueue(TransferDirection::Upload, name, is_folder, Plan::Upload { path, parent: parent.clone(), policy });
        }
        Ok(())
    }

    /// Gửi danh sách mỗi khi có thay đổi. Người xem mới thay người xem cũ.
    pub async fn watch_transfers(&self, send: impl Fn(Vec<Transfer>)) {
        let watch = async {
            let mut changed = self.transfers.changed.subscribe();
            loop {
                send(self.transfers.snapshot());
                if changed.changed().await.is_err() {
                    return;
                }
                tokio::time::sleep(REPORT_EVERY).await;
                changed.borrow_and_update();
            }
        };
        self.transfers.watching.run(watch).await;
    }

    pub fn cancel_transfer(&self, id: u32) {
        let stopped = self.transfers.update(id, |job| {
            let active = job.is_active();
            if active {
                job.info.state = TransferState::Cancelled;
                job.abort.take().inspect(AbortHandle::abort);
            }
            active
        });
        if stopped == Some(true) {
            self.record_uploads(id);
        }
    }

    /// Chạy lại các file chưa xong; file đã xong không bị tải lần nữa.
    pub fn retry_transfer(self: &Arc<Self>, id: u32) -> bool {
        self.refresh_targets();
        let ready = self.transfers.update(id, |job| {
            if job.is_active() || (job.plan.is_none() && job.steps.is_empty()) {
                return false;
            }
            let left: u64 = job.steps.iter().map(|step| step.size).sum();
            job.info.state = TransferState::Waiting;
            job.info.bytes = job.info.total_bytes.saturating_sub(left);
            job.info.error = None;
            job.info.failed.clear();
            true
        });
        if ready == Some(true) {
            self.start(id);
        }
        ready == Some(true)
    }

    /// Không còn việc nào chạy thì lần tải tới đọc lại folder đích từ Drive.
    fn refresh_targets(&self) {
        if !self.has_active_transfers() {
            self.transfers.targets.forget();
        }
    }

    pub fn clear_transfers(&self) {
        self.transfers.jobs.lock().expect("jobs lock").retain(Job::is_active);
        self.transfers.changed.send_replace(());
    }

    pub fn saved_at(&self, id: u32) -> Option<PathBuf> {
        self.transfers.update(id, |job| job.saved_at.clone()).flatten()
    }

    pub fn has_active_transfers(&self) -> bool {
        self.transfers.jobs.lock().expect("jobs lock").iter().any(Job::is_active)
    }

    /// Huỷ tất cả và quên danh sách, dùng khi đăng xuất.
    pub(super) fn stop_transfers(&self) {
        for job in self.transfers.jobs.lock().expect("jobs lock").drain(..) {
            job.abort.inspect(AbortHandle::abort);
        }
        *self.transfers.draft.lock().expect("draft lock") = None;
        self.transfers.targets.forget();
        self.transfers.changed.send_replace(());
    }

    /// Yêu cầu giống hệt việc đã có: đang chạy hoặc đã xong thì bỏ qua (false), dở dang thì chạy tiếp (true).
    fn reuse(self: &Arc<Self>, plan: &Plan) -> Option<bool> {
        let id = {
            let jobs = self.transfers.jobs.lock().expect("jobs lock");
            let same = jobs.iter().rev().find(|job| job.origin == *plan)?;
            if same.is_active() || same.is_up_to_date() {
                return Some(false);
            }
            same.info.id
        };
        self.retry_transfer(id).then_some(true)
    }

    /// Trả false nếu bỏ qua vì trùng.
    fn enqueue(self: &Arc<Self>, direction: TransferDirection, name: String, is_folder: bool, plan: Plan) -> bool {
        if let Some(accepted) = self.reuse(&plan) {
            return accepted;
        }
        let id = self.transfers.next_id.fetch_add(1, Ordering::Relaxed);
        let info = Transfer {
            id, direction, state: TransferState::Waiting, name, is_folder,
            bytes: 0, total_bytes: 0, done_files: 0, total_files: 0,
            error: None, failed: vec![], unchanged: 0, replaced: 0, outdated: vec![], can_reveal: false,
        };
        let job = Job { info, origin: plan.clone(), plan: Some(plan), steps: vec![], uploaded: vec![], saved_at: None, abort: None };
        self.transfers.jobs.lock().expect("jobs lock").push(job);
        self.start(id);
        true
    }

    fn start(self: &Arc<Self>, id: u32) {
        let workspace = self.clone();
        // Giữ khoá khi tạo việc để nó không thể xong trước khi có nút huỷ
        self.transfers.update(id, |job| {
            job.abort = Some(tokio::spawn(async move { workspace.run(id).await }).abort_handle());
        });
    }

    async fn run(&self, id: u32) {
        let outcome = self.work(id).await;
        self.record_uploads(id);
        self.transfers.update(id, |job| {
            job.info.error = outcome.err().or_else(|| job.info.failed.first().map(|item| item.error.clone()));
            job.info.state = if job.info.error.is_none() { TransferState::Done } else { TransferState::Failed };
            job.info.can_reveal = job.saved_at.is_some();
        });
    }

    async fn work(&self, id: u32) -> Result<()> {
        let plan = self.transfers.update(id, |job| job.plan.clone()).flatten();
        if let Some(plan) = plan {
            let _slot = self.transfers.slots.acquire().await;
            self.transfers.update(id, |job| job.info.state = TransferState::Running);
            let steps = match plan {
                Plan::Download { id: file, folder, .. } => self.expand_download(id, &file, &folder)?,
                Plan::Upload { path, parent, policy } => self.expand_upload(id, path, parent, policy).await?,
            };
            self.transfers.update(id, |job| {
                job.info.total_bytes = steps.iter().map(|step| step.size).sum();
                job.info.total_files = steps.len();
                (job.plan, job.steps) = (None, steps);
            });
        }
        let steps = self.transfers.update(id, |job| job.steps.clone()).unwrap_or_default();
        let mut running = stream::iter(steps)
            .map(|step| async move {
                let _slot = self.transfers.slots.acquire().await;
                self.transfers.update(id, |job| job.info.state = TransferState::Running);
                let outcome = self.perform(id, &step).await;
                (step, outcome)
            })
            .buffer_unordered(PARALLEL);
        while let Some((step, outcome)) = running.next().await {
            match outcome {
                Ok(finished) => {
                    self.transfers.update(id, |job| {
                        job.steps.retain(|other| other.key != step.key);
                        job.info.done_files += 1;
                        match finished {
                            Finished::Saved(path) => job.saved_at = job.saved_at.take().or(Some(path)),
                            Finished::Uploaded(merged) => match *merged {
                                Merged::Created(file) => job.uploaded.push(file),
                                Merged::Replaced(file) => {
                                    job.info.replaced += 1;
                                    job.uploaded.push(file);
                                }
                                Merged::Unchanged => job.info.unchanged += 1,
                                Merged::Outdated => job.info.outdated.push(FailedItem {
                                    id: step.key.to_string(),
                                    name: step.name,
                                    error: AppError::new(ErrorCode::OlderThanDrive, ""),
                                }),
                            },
                        }
                    });
                }
                // Các file còn lại chắc chắn cũng lỗi như vậy
                Err(error) if is_blocking(error.code) => return Err(error),
                Err(error) => {
                    self.transfers.update(id, |job| {
                        if job.info.failed.len() < MAX_LISTED_FAILURES {
                            job.info.failed.push(FailedItem { id: step.key.to_string(), name: step.name, error });
                        }
                    });
                }
            }
        }
        Ok(())
    }

    async fn perform(&self, id: u32, step: &Step) -> Result<Finished> {
        let client = self.client()?;
        let counted = AtomicU64::new(0);
        let progress = |at: u64| {
            let before = counted.swap(at, Ordering::Relaxed);
            self.transfers.update(id, |job| job.info.bytes = (job.info.bytes + at).saturating_sub(before));
        };
        let outcome = match &step.work {
            Work::Download { id, mime, folder } => {
                let (name, format) = match export::source(mime) {
                    export::Source::Original => (step.name.clone(), None),
                    export::Source::Export { mime, extension } => (format!("{}.{extension}", step.name), Some(mime)),
                    export::Source::Unsupported => {
                        return Err(AppError::new(ErrorCode::NotDownloadable, "loại file Google không xuất được"))
                    }
                };
                let file = names::NewFile::reserve(folder, &name)?;
                match client.download(id, format, file.partial(), &progress).await {
                    Ok(()) => file.finish().map(Finished::Saved).map_err(AppError::from),
                    Err(error) => Err(error),
                }
            }
            Work::Upload { path, parent, policy } => {
                let merged = self.transfers.targets.file(&client, (path, &step.name, parent), *policy, &progress).await;
                if matches!(merged, Ok(Merged::Unchanged | Merged::Outdated)) {
                    progress(step.size);
                }
                merged.map(|merged| Finished::Uploaded(Box::new(merged)))
            }
        };
        if outcome.is_err() {
            progress(0);
        }
        outcome
    }

    /// Tạo sẵn cây thư mục trên máy rồi trả về từng file cần tải.
    fn expand_download(&self, job_id: u32, id: &str, folder: &Path) -> Result<Vec<Step>> {
        self.read(|data| {
            let step = |file: &DriveFile, folder: &Path| Step {
                key: 0,
                name: file.name.clone(),
                size: file.size,
                work: Work::Download { id: file.id.clone(), mime: file.mime_type.clone(), folder: folder.to_owned() },
            };
            let gone = || AppError::new(ErrorCode::NotFound, "không tìm thấy mục");
            let top = data.index.get(id).filter(|f| !f.trashed).ok_or_else(gone)?;
            if !top.is_folder() {
                return Ok(vec![step(top, folder)]);
            }
            let root = names::create_folder(folder, &top.name)?;
            self.transfers.update(job_id, |job| job.saved_at = Some(root.clone()));
            let mut steps = Vec::new();
            let mut waiting = vec![(id.to_owned(), root)];
            while let Some((id, folder)) = waiting.pop() {
                for file in data.index.children(&id) {
                    if file.is_folder() {
                        waiting.push((file.id.clone(), names::create_folder(&folder, &file.name)?));
                    } else {
                        steps.push(step(file, &folder));
                    }
                }
            }
            Ok(numbered(steps))
        })
    }

    /// Tạo sẵn các folder còn thiếu trên Drive rồi trả về từng file cần gửi.
    async fn expand_upload(&self, job_id: u32, path: PathBuf, parent: String, policy: ConflictPolicy) -> Result<Vec<Step>> {
        let client = self.client()?;
        let entries = tokio::task::spawn_blocking(move || local::walk(&path))
            .await
            .map_err(|_| AppError::new(ErrorCode::LocalFile, "không đọc được folder"))??;
        let mut created: std::collections::HashMap<PathBuf, String> = Default::default();
        let mut steps = Vec::new();
        for entry in entries {
            let (path, size) = match &entry {
                local::Entry::Folder { path } => (path, None),
                local::Entry::File { path, size } => (path, Some(*size)),
            };
            let inside = path.parent().and_then(|folder| created.get(folder)).unwrap_or(&parent).clone();
            let name = local::name(path);
            match size {
                Some(size) => {
                    let work = Work::Upload { path: path.clone(), parent: inside, policy };
                    steps.push(Step { key: 0, name, size, work });
                }
                None => {
                    let (folder, _) = self.transfers.targets.folder(&client, &name, &inside).await?;
                    created.insert(path.clone(), folder.id.clone());
                    self.transfers.update(job_id, |job| job.uploaded.push(folder));
                }
            }
        }
        Ok(numbered(steps))
    }

    /// Đưa file đã tải lên vào kết quả quét, gộp một lần vì dựng lại chỉ mục tốn thời gian.
    fn record_uploads(&self, id: u32) {
        let files = self.transfers.update(id, |job| std::mem::take(&mut job.uploaded)).unwrap_or_default();
        if !files.is_empty() {
            self.change(|data| data.uploaded(files));
        }
    }
}

fn numbered(mut steps: Vec<Step>) -> Vec<Step> {
    for (key, step) in steps.iter_mut().enumerate() {
        step.key = key;
    }
    steps
}

fn is_blocking(code: ErrorCode) -> bool {
    matches!(code, ErrorCode::AuthExpired | ErrorCode::Offline | ErrorCode::RateLimited | ErrorCode::StorageFull)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use serde_json::json;
    use wiremock::{matchers::*, Mock, MockServer, Request, ResponseTemplate};

    use super::*;
    use crate::{analysis::{index::ROOT, testing::*}, workspace::testing::scanned};

    async fn settled(workspace: &Workspace) -> Vec<Transfer> {
        for _ in 0..500 {
            if !workspace.has_active_transfers() {
                return workspace.transfers.snapshot();
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("tải không kết thúc: {:?}", workspace.transfers.snapshot());
    }

    async fn content(server: &MockServer, id: &str, response: ResponseTemplate) {
        Mock::given(path(format!("/files/{id}"))).and(query_param("alt", "media")).respond_with(response).mount(server).await;
    }

    fn named(id: &str, name: &str, file: DriveFile) -> DriveFile {
        DriveFile { id: id.into(), name: name.into(), ..file }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn downloads_folder_and_retries_only_failed_files() {
        let (server, workspace, _dir) = scanned(vec![
            folder("d", "R"), folder("sub", "d"),
            named("a", "../a.txt", file("a", "sub", 3)), named("b", "same", file("b", "d", 3)), named("c", "same", file("c", "d", 3)),
            DriveFile { mime_type: "application/vnd.google-apps.document".into(), ..file("doc", "d", 0) },
        ]).await;
        let workspace = Arc::new(workspace);
        Mock::given(path("/files/a")).respond_with(ResponseTemplate::new(403)).up_to_n_times(1).mount(&server).await;
        for id in ["a", "b", "c"] {
            content(&server, id, ResponseTemplate::new(200).set_body_string("abc")).await;
        }
        Mock::given(path("/files/doc/export")).respond_with(ResponseTemplate::new(200).set_body_string("word")).mount(&server).await;
        let target = tempfile::tempdir().unwrap();
        fs::create_dir(target.path().join("d")).unwrap();

        workspace.download(&["d".into(), "b".into()], target.path()).unwrap();
        let jobs = settled(&workspace).await;
        assert_eq!(jobs.len(), 1);
        assert_eq!((jobs[0].state, jobs[0].done_files, jobs[0].bytes), (TransferState::Failed, 3, 10));
        assert_eq!(jobs[0].failed[0].name, "../a.txt");

        workspace.retry_transfer(jobs[0].id);
        assert_eq!(settled(&workspace).await[0].state, TransferState::Done);
        let root = target.path().join("d (1)");
        assert_eq!(fs::read_to_string(root.join("sub/.._a.txt")).unwrap(), "abc");
        assert_eq!(fs::read_to_string(root.join("doc.docx")).unwrap(), "word");
        assert!(root.join("same").exists() && root.join("same (1)").exists());
        assert_eq!(fs::read_dir(&root).unwrap().count(), 4);
        assert_eq!(workspace.saved_at(jobs[0].id), Some(root));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn repeated_downloads_make_one_copy() {
        let dated = |time: &str| DriveFile { modified_time: Some(time.into()), ..file("a", "R", 3) };
        let (server, workspace, _dir) = scanned(vec![dated("2026-01-01T00:00:00Z"), file("b", "R", 3)]).await;
        let workspace = Arc::new(workspace);
        content(&server, "a", ResponseTemplate::new(200).set_body_string("abc").set_delay(Duration::from_millis(200))).await;
        content(&server, "b", ResponseTemplate::new(200).set_body_string("abc")).await;
        let (target, other) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let count = |dir: &tempfile::TempDir| fs::read_dir(dir.path()).unwrap().count();
        let ids = ["a".to_string(), "b".to_string()];

        assert_eq!(workspace.download(&ids[..1], target.path()).unwrap(), 0);
        // Đang tải: không tạo thêm, kể cả khi chọn nơi lưu khác
        assert_eq!(workspace.download(&ids, other.path()).unwrap(), 1);
        settled(&workspace).await;
        assert_eq!((count(&target), count(&other)), (1, 1));

        // Đã tải: bỏ qua, trừ khi lưu chỗ khác, file trên máy đã mất, hoặc file trên Drive đã sửa
        assert_eq!(workspace.download(&ids[..1], target.path()).unwrap(), 1);
        assert_eq!(workspace.download(&ids[..1], other.path()).unwrap(), 0);
        settled(&workspace).await;
        fs::remove_file(target.path().join("a")).unwrap();
        assert_eq!(workspace.download(&ids[..1], target.path()).unwrap(), 0);
        settled(&workspace).await;
        assert!(target.path().join("a").exists());
        workspace.change(|data| data.index.update(vec![dated("2026-02-02T00:00:00Z")]));
        assert_eq!(workspace.download(&ids[..1], target.path()).unwrap(), 0);
        settled(&workspace).await;
        assert_eq!(count(&target), 2);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn asking_again_after_a_failure_retries_the_same_job() {
        let (server, workspace, _dir) = scanned(vec![file("a", "R", 3)]).await;
        let workspace = Arc::new(workspace);
        Mock::given(path("/files/a")).respond_with(ResponseTemplate::new(403)).up_to_n_times(1).mount(&server).await;
        content(&server, "a", ResponseTemplate::new(200).set_body_string("abc")).await;
        let target = tempfile::tempdir().unwrap();
        for expected in [TransferState::Failed, TransferState::Done] {
            assert_eq!(workspace.download(&["a".into()], target.path()).unwrap(), 0);
            let jobs = settled(&workspace).await;
            assert_eq!((jobs.len(), jobs[0].state), (1, expected));
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn cancelling_removes_the_partial_file() {
        let (server, workspace, _dir) = scanned(vec![file("a", "R", 3)]).await;
        let workspace = Arc::new(workspace);
        content(&server, "a", ResponseTemplate::new(200).set_body_string("abc").set_delay(Duration::from_secs(30))).await;
        let target = tempfile::tempdir().unwrap();
        workspace.download(&["a".into()], target.path()).unwrap();
        while fs::read_dir(target.path()).unwrap().count() == 0 {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        workspace.cancel_transfer(workspace.transfers.snapshot()[0].id);
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert_eq!(fs::read_dir(target.path()).unwrap().count(), 0);
        assert_eq!(workspace.transfers.snapshot()[0].state, TransferState::Cancelled);
        workspace.clear_transfers();
        assert!(workspace.transfers.snapshot().is_empty());
    }

    /// Folder đích có sẵn các mục cho trước, được đọc đúng `times` lần.
    async fn holds(server: &MockServer, folder: &str, files: serde_json::Value, times: u64) {
        Mock::given(method("GET")).and(path("/files")).and(query_param("q", format!("'me' in owners and trashed=false and '{folder}' in parents")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"files": files}))).expect(times).mount(server).await;
    }

    /// Hai folder "Ảnh" ở hai nơi cùng gộp vào folder "Ảnh" đã có trên Drive.
    #[tokio::test(flavor = "multi_thread")]
    async fn merges_folders_and_files_with_the_same_name() {
        for policy in [ConflictPolicy::KeepNewer, ConflictPolicy::KeepBoth] {
            let (server, workspace, _dir) = scanned(vec![named("photos", "Ảnh", folder("photos", "R")), file("old", "photos", 4)]).await;
            let workspace = Arc::new(workspace);
            let on_drive = |id: &str, name: &str, md5: &str, size: &str, time: &str| {
                json!({"id": id, "name": name, "parents": ["photos"], "md5Checksum": md5, "size": size, "modifiedTime": time})
            };
            holds(&server, "R", json!([{"id": "photos", "name": "Ảnh", "parents": ["R"], "mimeType": "application/vnd.google-apps.folder"}]), 1).await;
            holds(&server, "photos", json!([
                on_drive("same", "same.txt", "900150983cd24fb0d6963f7d28e17f72", "3", "2000-01-01T00:00:00Z"),
                on_drive("old", "old.txt", "x", "4", "2000-01-01T00:00:00Z"),
                on_drive("newer", "newer.txt", "x", "3", "2100-01-01T00:00:00Z"),
            ]), 1).await;
            Mock::given(method("POST")).and(path("/files")).respond_with(ResponseTemplate::new(500)).expect(0).mount(&server).await;
            let base = server.uri();
            Mock::given(path_regex("^/upload/files")).respond_with(move |request: &Request| {
                let body: serde_json::Value = request.body_json().unwrap();
                let id = match request.url.path().strip_prefix("/upload/files/") {
                    Some(id) => {
                        assert!(request.method.as_str() == "PATCH" && body.get("name").is_none() && body.get("parents").is_none());
                        id.to_owned()
                    }
                    None => format!("new-{}", body["name"].as_str().unwrap()),
                };
                ResponseTemplate::new(200).insert_header("location", format!("{base}/session?id={id}"))
            }).mount(&server).await;
            Mock::given(method("PUT")).and(path("/session")).respond_with(|request: &Request| {
                let (_, id) = request.url.query_pairs().next().unwrap();
                ResponseTemplate::new(200).set_body_json(json!({
                    "id": id, "name": id, "parents": ["photos"], "md5Checksum": "900150983cd24fb0d6963f7d28e17f72",
                    "size": "3", "quotaBytesUsed": "3", "modifiedTime": "2026-01-01T00:00:00Z"
                }))
            }).mount(&server).await;

            let source = tempfile::tempdir().unwrap();
            let folders = ["1/Ảnh", "2/Ảnh"].map(|name| source.path().join(name));
            for folder in &folders {
                fs::create_dir_all(folder).unwrap();
                fs::write(folder.join("both.txt"), "abc").unwrap();
            }
            for name in ["same.txt", "old.txt", "newer.txt"] {
                fs::write(folders[0].join(name), "abc").unwrap();
            }
            let draft = workspace.draft_upload(folders.to_vec());
            workspace.upload(draft.id, ROOT, policy).unwrap();
            let jobs = settled(&workspace).await;
            assert!(jobs.iter().all(|job| job.state == TransferState::Done && job.bytes == job.total_bytes), "{jobs:?}");
            let sum = |count: fn(&Transfer) -> usize| jobs.iter().map(count).sum::<usize>();
            let counts = (sum(|j| j.unchanged), sum(|j| j.replaced), sum(|j| j.outdated.len()));
            // "both.txt" có ở cả hai folder nhưng chỉ lên Drive một lần
            let mut sent: Vec<_> = server.received_requests().await.unwrap().iter()
                .filter(|r| r.url.path() == "/session").map(|r| r.url.query_pairs().next().unwrap().1.into_owned()).collect();
            sent.sort();
            if policy == ConflictPolicy::KeepNewer {
                assert_eq!((counts, sent.as_slice()), ((2, 1, 1), ["new-both.txt", "old"].map(String::from).as_slice()));
                // 80 + 3 byte mới, và file 4 byte được thay bằng 3 byte
                assert_eq!(workspace.read(|data| Ok(data.quota.drive_usage)).unwrap(), 82);
            } else {
                assert_eq!((counts, sent.as_slice()), ((2, 0, 0), ["new-both.txt", "new-newer.txt", "new-old.txt"].map(String::from).as_slice()));
            }
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn uploads_folder_tree_and_updates_the_index() {
        let (server, workspace, _dir) = scanned(vec![]).await;
        let workspace = Arc::new(workspace);
        holds(&server, "R", json!([]), 1).await;
        let created = |request: &Request| {
            let body: serde_json::Value = request.body_json().unwrap();
            let name = body["name"].as_str().unwrap().to_owned();
            ResponseTemplate::new(200).set_body_json(json!({
                "id": format!("id-{name}"), "name": name, "parents": body["parents"], "mimeType": "application/vnd.google-apps.folder"
            }))
        };
        Mock::given(method("POST")).and(path("/files")).respond_with(created).mount(&server).await;
        let base = server.uri();
        Mock::given(method("POST")).and(path("/upload/files")).respond_with(move |request: &Request| {
            let body: serde_json::Value = request.body_json().unwrap();
            assert!(body["modifiedTime"].is_string());
            let link = format!("{base}/session?name={}&parent={}", body["name"].as_str().unwrap(), body["parents"][0].as_str().unwrap());
            ResponseTemplate::new(200).insert_header("location", link)
        }).mount(&server).await;
        Mock::given(method("PUT")).and(path("/session")).respond_with(|request: &Request| {
            let query: std::collections::HashMap<_, _> = request.url.query_pairs().into_owned().collect();
            ResponseTemplate::new(200).set_body_json(json!({
                "id": format!("id-{}", query["name"]), "name": query["name"], "parents": [query["parent"]],
                "quotaBytesUsed": request.body.len().to_string()
            }))
        }).mount(&server).await;

        let source = tempfile::tempdir().unwrap();
        let top = source.path().join("album");
        fs::create_dir_all(top.join("sub")).unwrap();
        fs::write(top.join("sub/a.jpg"), "12345").unwrap();
        fs::write(top.join(".DS_Store"), "x").unwrap();
        let draft = workspace.draft_upload(vec![top]);
        assert_eq!(draft.names, ["album"]);
        assert!(workspace.upload(draft.id + 1, ROOT, ConflictPolicy::KeepNewer).is_err());
        workspace.upload(draft.id, ROOT, ConflictPolicy::KeepNewer).unwrap();
        let jobs = settled(&workspace).await;
        assert_eq!((jobs[0].state, jobs[0].bytes, jobs[0].total_files), (TransferState::Done, 5, 1));
        workspace.read(|data| {
            let path = data.index.path(data.index.get("id-a.jpg").unwrap());
            assert_eq!(path.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Drive của tôi", "album", "sub"]);
            assert_eq!((data.index.totals("id-album").size, data.quota.drive_usage), (5, 85));
            Ok(())
        }).unwrap();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn full_storage_is_reported() {
        let (server, workspace, _dir) = scanned(vec![]).await;
        let workspace = Arc::new(workspace);
        holds(&server, "R", json!([]), 1).await;
        Mock::given(path("/upload/files")).respond_with(
            ResponseTemplate::new(403).set_body_json(json!({"error": {"errors": [{"reason": "storageQuotaExceeded"}]}}))
        ).mount(&server).await;
        let source = tempfile::tempdir().unwrap();
        fs::write(source.path().join("a"), "1").unwrap();
        let draft = workspace.draft_upload(vec![source.path().join("a")]);
        workspace.upload(draft.id, ROOT, ConflictPolicy::KeepNewer).unwrap();
        let jobs = settled(&workspace).await;
        assert_eq!(jobs[0].error.as_ref().unwrap().code, ErrorCode::StorageFull);
    }
}
