//! Nhật ký các mục không xoá, khôi phục hoặc chuyển được, để người dùng xem lại sau.
use super::{scan::now, Workspace};
use crate::{
    dto::{BatchResult, LogAction, LogEntry},
    error::Result,
};

const MAX_ENTRIES: usize = 500;

impl Workspace {
    /// Mới nhất trước.
    pub fn log(&self) -> Result<Vec<LogEntry>> {
        let _writing = self.logging.lock().expect("log lock");
        self.read_log()
    }

    pub fn clear_log(&self) -> Result<()> {
        let _writing = self.logging.lock().expect("log lock");
        self.store.save_log(b"[]")
    }

    /// Ghi lại phần thất bại rồi trả nguyên kết quả.
    pub(super) fn logged(&self, action: LogAction, result: BatchResult) -> BatchResult {
        if result.failed.is_empty() {
            return result;
        }
        let _writing = self.logging.lock().expect("log lock");
        let location = |id: &str| {
            let names = self.read(|data| {
                let path = data.index.get(id).map(|file| data.index.path(file)).unwrap_or_default();
                Ok(path.into_iter().map(|folder| folder.name).collect::<Vec<_>>())
            });
            names.unwrap_or_default().join(" › ")
        };
        let at = now().as_millis() as i64;
        let mut entries: Vec<_> = result
            .failed
            .iter()
            .map(|item| LogEntry { at, action, name: item.name.clone(), location: location(&item.id), error: item.error.clone() })
            .collect();
        entries.extend(self.read_log().unwrap_or_default());
        entries.truncate(MAX_ENTRIES);
        // Không ghi được nhật ký thì vẫn phải báo kết quả thao tác
        if let Ok(bytes) = serde_json::to_vec(&entries) {
            let _ = self.store.save_log(&bytes);
        }
        result
    }

    /// Nhật ký hỏng hoặc của phiên bản khác thì coi như trống.
    fn read_log(&self) -> Result<Vec<LogEntry>> {
        Ok(self.store.load_log()?.and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default())
    }
}

#[cfg(test)]
mod tests {
    use wiremock::{matchers::*, Mock, ResponseTemplate};

    use super::*;
    use crate::{analysis::testing::*, error::ErrorCode, workspace::testing::scanned};

    #[tokio::test]
    async fn keeps_failed_items_until_cleared_or_signed_out() {
        let (server, workspace, dir) = scanned(vec![folder("d", "R"), file("locked", "d", 5), file("ok", "R", 5)]).await;
        Mock::given(path("/files/locked")).respond_with(ResponseTemplate::new(403)).mount(&server).await;
        Mock::given(path("/files/ok")).respond_with(ResponseTemplate::new(200).set_body_string("{}")).mount(&server).await;
        workspace.trash(&["ok".into(), "locked".into()], |_| ()).await.unwrap();
        workspace.move_to(&["locked".into()], "root", |_| ()).await.unwrap();

        let log = workspace.log().unwrap();
        assert_eq!(log.iter().map(|e| (e.action, e.name.as_str())).collect::<Vec<_>>(), [(LogAction::Move, "locked"), (LogAction::Trash, "locked")]);
        assert_eq!((log[0].error.code, log[0].location.as_str()), (ErrorCode::PermissionDenied, "Drive của tôi › d"));
        let raw = std::fs::read(dir.path().join("log.enc")).unwrap();
        assert!(!raw.windows(6).any(|w| w == b"locked"));

        workspace.clear_log().unwrap();
        assert!(workspace.log().unwrap().is_empty());
        workspace.store.clear().unwrap();
        assert!(!dir.path().join("log.enc").exists());
    }
}
