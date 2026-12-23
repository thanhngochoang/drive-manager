//! Đếm tiến độ và đánh dấu việc đang chạy, dùng chung cho di chuyển, xoá và khôi phục.
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Mutex,
};

use crate::dto::BatchProgress;

pub(super) struct Counter<'a> {
    progress: Mutex<BatchProgress>,
    report: &'a (dyn Fn(BatchProgress) + Send + Sync),
}

impl<'a> Counter<'a> {
    pub fn new(total: usize, report: &'a (dyn Fn(BatchProgress) + Send + Sync)) -> Self {
        let counter = Self { progress: Mutex::new(BatchProgress { total, ..Default::default() }), report };
        counter.count(|_| ());
        counter
    }

    /// Giữ khoá trong lúc báo, để các con số tới giao diện đúng thứ tự.
    pub fn count(&self, change: impl FnOnce(&mut BatchProgress)) {
        let mut progress = self.progress.lock().expect("progress lock");
        change(&mut progress);
        (self.report)(progress.clone());
    }

    pub fn finished(&self, ok: bool) {
        self.count(|p| if ok { p.done += 1 } else { p.failed += 1 });
    }
}

/// Tự giảm khi xong, kể cả khi lỗi hoặc bị huỷ giữa chừng, để app không bị kẹt không đóng được.
pub(super) struct WorkGuard<'a>(&'a AtomicUsize);

impl<'a> WorkGuard<'a> {
    pub fn new(count: &'a AtomicUsize) -> Self {
        count.fetch_add(1, Ordering::SeqCst);
        Self(count)
    }
}

impl Drop for WorkGuard<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}
