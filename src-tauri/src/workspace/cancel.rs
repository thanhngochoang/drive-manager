use std::{future::Future, sync::Mutex};

use tokio::sync::oneshot;

/// Cho phép huỷ thao tác đang chạy; bắt đầu thao tác mới sẽ huỷ thao tác cũ.
#[derive(Default)]
pub struct CancelSlot(Mutex<Option<oneshot::Sender<()>>>);

impl CancelSlot {
    /// Trả None nếu bị huỷ trước khi xong.
    pub async fn run<T>(&self, work: impl Future<Output = T>) -> Option<T> {
        let (sender, cancelled) = oneshot::channel();
        *self.0.lock().expect("cancel lock") = Some(sender);
        tokio::select! {
            result = work => Some(result),
            _ = cancelled => None,
        }
    }

    pub fn cancel(&self) {
        self.0.lock().expect("cancel lock").take();
    }
}
