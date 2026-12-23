//! Kết hợp Drive và phân tích thành các thao tác của ứng dụng; không phụ thuộc Tauri.
mod cache;
mod cancel;
mod cleanup;
mod combine;
mod data;
mod details;
mod journal;
mod merge;
mod preview;
mod progress;
mod relocate;
mod rename;
mod scan;
mod session;
mod transfers;

use std::{path::PathBuf, sync::{atomic::{AtomicUsize, Ordering}, Arc, Mutex, RwLock}};

use crate::{
    auth::{oauth::OAuthConfig, token_store::{KeyVault, TokenStore}},
    drive::client::DriveClient,
    error::{AppError, ErrorCode, Result},
    media::stream::VideoStream,
};
use cancel::CancelSlot;
pub use data::ScanData;
use transfers::Transfers;

pub struct Workspace {
    http: reqwest::Client,
    config: Option<OAuthConfig>,
    api: String,
    store: TokenStore,
    client: Mutex<Option<Arc<DriveClient>>>,
    data: RwLock<Option<ScanData>>,
    /// Quét và xoá không chạy chồng nhau, để kết quả quét không ghi đè thay đổi mới.
    busy: tokio::sync::Mutex<()>,
    /// Số việc di chuyển, xoá, khôi phục đang chạy hoặc đang chờ; lớn hơn 0 thì không được đóng app
    working: AtomicUsize,
    signing_in: CancelSlot,
    scanning: CancelSlot,
    previewing: CancelSlot,
    transfers: Transfers,
    /// Mỗi lần chỉ một nơi đọc rồi ghi nhật ký
    logging: Mutex<()>,
    /// (file và phiên bản, dữ liệu) của video đang xem
    watching: Mutex<Option<(String, Arc<VideoStream>)>>,
}

impl Workspace {
    pub fn new(
        http: reqwest::Client,
        config: Option<OAuthConfig>,
        api: &str,
        session_file: PathBuf,
        vault: Box<dyn KeyVault>,
    ) -> Self {
        Self {
            http,
            config,
            api: api.into(),
            store: TokenStore::new(session_file, vault).readable_extras(cfg!(all(debug_assertions, not(test)))),
            client: Mutex::default(),
            data: RwLock::default(),
            busy: tokio::sync::Mutex::default(),
            working: AtomicUsize::default(),
            signing_in: CancelSlot::default(),
            scanning: CancelSlot::default(),
            previewing: CancelSlot::default(),
            transfers: Transfers::default(),
            logging: Mutex::default(),
            watching: Mutex::default(),
        }
    }

    pub fn is_working(&self) -> bool {
        self.working.load(Ordering::SeqCst) > 0
    }

    fn client(&self) -> Result<Arc<DriveClient>> {
        self.client
            .lock()
            .expect("client lock")
            .clone()
            .ok_or_else(|| AppError::new(ErrorCode::AuthExpired, "chưa đăng nhập"))
    }

    fn set_client(&self, client: Option<Arc<DriveClient>>) {
        self.close_video();
        *self.client.lock().expect("client lock") = client;
    }

    fn set_data(&self, data: Option<ScanData>) {
        *self.data.write().expect("data lock") = data;
    }

    /// Đọc kết quả quét gần nhất.
    pub fn read<T>(&self, read: impl FnOnce(&ScanData) -> Result<T>) -> Result<T> {
        let data = self.data.read().expect("data lock");
        read(data.as_ref().ok_or_else(|| AppError::new(ErrorCode::NotScanned, "chưa quét"))?)
    }

    fn change<T>(&self, change: impl FnOnce(&mut ScanData) -> T) -> Option<T> {
        self.data.write().expect("data lock").as_mut().map(change)
    }
}

#[cfg(test)]
pub mod testing {
    use serde_json::json;
    use wiremock::{matchers::path, Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::{
        auth::{oauth::testing::config, token_store::testing::MemoryVault},
        drive::models::DriveFile,
        dto::Quota,
    };

    /// Workspace đã đăng nhập, trỏ tới máy chủ giả.
    pub fn workspace(base: &str) -> (Workspace, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let workspace = Workspace::new(
            crate::drive::http::plain(),
            Some(config(base)),
            base,
            dir.path().join("session.enc"),
            Box::new(MemoryVault::default()),
        );
        workspace.store.save("refresh").unwrap();
        workspace.set_client(Some(Arc::new(DriveClient::for_test(base))));
        (workspace, dir)
    }

    /// Như trên, kèm máy chủ giả và kết quả quét gồm các mục cho trước.
    pub async fn scanned(files: Vec<DriveFile>) -> (MockServer, Workspace, tempfile::TempDir) {
        let server = MockServer::start().await;
        let token = json!({"access_token": "a", "expires_in": 3600});
        Mock::given(path("/token")).respond_with(ResponseTemplate::new(200).set_body_json(token)).mount(&server).await;
        let (workspace, dir) = workspace(&server.uri());
        let quota = Quota { usage: 100, drive_usage: 80, ..Default::default() };
        workspace.set_data(Some(ScanData { index: crate::analysis::testing::index(files), quota, change_token: "t0".into(), updated_at: None }));
        (server, workspace, dir)
    }
}
