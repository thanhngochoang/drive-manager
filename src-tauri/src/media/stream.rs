//! Tải video liên tục như trình duyệt: một kết nối mở sẵn đọc dần về phía trước,
//! dữ liệu về tới đâu đưa cho trình phát tới đó. Chỉ tua ra ngoài phần đã tải mới mở kết nối khác.
use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex, MutexGuard},
    time::Duration,
};

use futures::{future::BoxFuture, stream::BoxStream, StreamExt};
use tokio::{sync::Notify, task::AbortHandle, time::timeout};

use crate::error::{AppError, ErrorCode, Result};

/// Đơn vị lưu trong RAM; đủ một trang là trình phát dùng được ngay.
const PAGE: u64 = 64 << 10;
/// Tải trước tối đa khi đang phát, và khi trình phát mới chỉ dò cấu trúc file.
const AHEAD: u64 = 32 << 20;
const AHEAD_OF_PROBE: u64 = 1 << 20;
/// Còn ít hơn mức này thì nối tiếp việc tải trước.
const REFILL: u64 = AHEAD / 2;
const KEPT_PAGES: usize = ((96 << 20) / PAGE) as usize;
/// Dữ liệu cách kết nối đang chạy không quá mức này thì chờ, vì nhanh hơn mở kết nối mới.
const NEAR: u64 = 2 << 20;
/// Phần đầu, phần mục lục ở cuối file và chỗ đang xem.
const MAX_READERS: usize = 3;
const STALLED: Duration = Duration::from_secs(20);
/// Đã tải đủ mà không ai cần thêm thì nhả kết nối.
const IDLE: Duration = Duration::from_secs(10);
const RETRIES: u32 = 3;
const RETRY_WAIT: Duration = Duration::from_millis(500);

pub type Body = BoxStream<'static, Result<Vec<u8>>>;
/// Mở nội dung file từ một vị trí tới hết.
pub type Open = Box<dyn Fn(u64) -> BoxFuture<'static, Result<Body>> + Send + Sync>;

pub struct VideoStream(Arc<Shared>);

struct Shared {
    size: u64,
    open: Open,
    state: Mutex<State>,
    changed: Notify,
}

#[derive(Default)]
struct State {
    /// Số trang → (lần dùng gần nhất, dữ liệu)
    pages: BTreeMap<u64, (u64, Vec<u8>)>,
    clock: u64,
    readers: Vec<Reader>,
    next_id: u64,
    failure: Option<AppError>,
    closed: bool,
}

struct Reader {
    id: u64,
    /// Trang sắp có
    page: u64,
    /// Được tải tới vị trí này
    limit: u64,
    used: u64,
    abort: Option<AbortHandle>,
}

impl State {
    fn reader(&mut self, id: u64) -> Option<&mut Reader> {
        self.readers.iter_mut().find(|reader| reader.id == id)
    }

    /// Các byte liền nhau đã có kể từ `start`.
    fn collect(&mut self, start: u64, end: u64) -> Vec<u8> {
        self.clock += 1;
        let mut bytes = Vec::new();
        let mut at = start;
        while at < end {
            let Some((used, page)) = self.pages.get_mut(&(at / PAGE)) else { break };
            *used = self.clock;
            let from = (at % PAGE) as usize;
            let to = page.len().min(from + (end - at) as usize);
            if from >= to {
                break;
            }
            bytes.extend_from_slice(&page[from..to]);
            at += (to - from) as u64;
        }
        bytes
    }

    fn store(&mut self, page: u64, bytes: Vec<u8>) {
        self.clock += 1;
        self.pages.insert(page, (self.clock, bytes));
        if self.pages.len() > KEPT_PAGES {
            let oldest = self.pages.iter().min_by_key(|(_, (used, _))| *used).map(|(page, _)| *page);
            oldest.map(|page| self.pages.remove(&page));
        }
    }
}

impl VideoStream {
    pub fn new(size: u64, open: Open) -> Self {
        Self(Arc::new(Shared { size, open, state: Mutex::default(), changed: Notify::new() }))
    }

    /// Mẩu nhỏ thì trả đủ; đoạn lớn thì trả ngay phần đã có, trình phát sẽ hỏi tiếp.
    pub async fn read(&self, start: u64, len: u64) -> Result<Vec<u8>> {
        let shared = &self.0;
        let end = start.saturating_add(len).min(shared.size);
        if start >= end {
            return Ok(Vec::new());
        }
        let probe = len <= PAGE;
        let enough = if probe { end - start } else { 1 };
        let ahead = if probe { AHEAD_OF_PROBE } else { AHEAD };
        let mut asked = false;
        loop {
            let changed = shared.changed.notified();
            tokio::pin!(changed);
            changed.as_mut().enable();
            {
                let mut state = shared.lock();
                if state.closed {
                    return Err(AppError::new(ErrorCode::PreviewCancelled, "đã đóng video"));
                }
                let bytes = state.collect(start, end);
                let have = start + bytes.len() as u64;
                if bytes.len() as u64 >= enough {
                    if !probe {
                        shared.read_ahead(&mut state, have, have + ahead);
                    }
                    return Ok(bytes);
                }
                if let Some(error) = state.failure.take_if(|_| asked) {
                    return Err(error);
                }
                shared.want(&mut state, have / PAGE, have + ahead);
                asked = true;
            }
            changed.await;
        }
    }

    /// Ngừng tải và trả lại bộ nhớ.
    pub fn close(&self) {
        let mut state = self.0.lock();
        state.readers.drain(..).filter_map(|reader| reader.abort).for_each(|abort| abort.abort());
        state.pages.clear();
        state.closed = true;
        drop(state);
        self.0.changed.notify_waiters();
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().expect("video lock")
    }

    /// Bảo đảm có kết nối sẽ đưa tới trang này.
    fn want(self: &Arc<Self>, state: &mut State, page: u64, limit: u64) {
        state.clock += 1;
        let clock = state.clock;
        let near = |reader: &&mut Reader| reader.page <= page && page - reader.page <= NEAR / PAGE;
        if let Some(reader) = state.readers.iter_mut().filter(near).max_by_key(|reader| reader.page) {
            reader.used = clock;
            if limit > reader.limit {
                reader.limit = limit;
                self.changed.notify_waiters();
            }
            return;
        }
        if state.readers.len() >= MAX_READERS {
            let oldest = (0..state.readers.len()).min_by_key(|at| state.readers[*at].used).unwrap_or_default();
            if let Some(abort) = state.readers.remove(oldest).abort {
                abort.abort();
            }
            // Ai đang chờ kết nối vừa bỏ thì tự mở lại
            self.changed.notify_waiters();
        }
        state.next_id += 1;
        let id = state.next_id;
        state.failure = None;
        let task = tokio::spawn(self.clone().run(id, page));
        state.readers.push(Reader { id, page, limit, used: clock, abort: Some(task.abort_handle()) });
    }

    fn read_ahead(self: &Arc<Self>, state: &mut State, from: u64, limit: u64) {
        let last = (from + REFILL).min(self.size).div_ceil(PAGE);
        let missing = (from / PAGE..last).find(|page| !state.pages.contains_key(page));
        match missing {
            Some(page) => self.want(state, page, limit),
            // Kết nối đã ở xa phía trước: chỉ nới giới hạn
            None => {
                let reach = from / PAGE..=(from + AHEAD) / PAGE;
                if let Some(reader) = state.readers.iter_mut().find(|r| reach.contains(&r.page) && r.limit < limit) {
                    reader.limit = limit;
                    self.changed.notify_waiters();
                }
            }
        }
    }

    async fn run(self: Arc<Self>, id: u64, first: u64) {
        let result = self.download(id, first).await;
        let mut state = self.lock();
        state.readers.retain(|reader| reader.id != id);
        if let Err(error) = result {
            state.failure = Some(error);
        }
        drop(state);
        self.changed.notify_waiters();
    }

    async fn download(&self, id: u64, mut page: u64) -> Result<()> {
        let mut failures = 0;
        while page * PAGE < self.size {
            let before = page;
            let error = match self.follow(id, &mut page).await {
                Ok(()) => return Ok(()),
                Err(error) => error,
            };
            failures = if page > before { 1 } else { failures + 1 };
            if failures > RETRIES || !matches!(error.code, ErrorCode::Offline | ErrorCode::RateLimited) {
                return Err(error);
            }
            tokio::time::sleep(RETRY_WAIT * failures).await;
        }
        Ok(())
    }

    /// Đọc một kết nối cho tới hết file, tới phần đã có, hoặc tới khi không ai cần nữa.
    async fn follow(&self, id: u64, page: &mut u64) -> Result<()> {
        let mut body = timeout(STALLED, (self.open)(*page * PAGE)).await.map_err(|_| stalled())??;
        let mut buffer = Vec::with_capacity(PAGE as usize);
        loop {
            let chunk = timeout(STALLED, body.next()).await.map_err(|_| stalled())?.ok_or_else(stalled)??;
            let mut rest = chunk.as_slice();
            while !rest.is_empty() {
                let full = PAGE.min(self.size - *page * PAGE) as usize;
                let (part, after) = rest.split_at(rest.len().min(full - buffer.len()));
                buffer.extend_from_slice(part);
                rest = after;
                if buffer.len() < full {
                    continue;
                }
                let next_known = {
                    let mut state = self.lock();
                    state.store(*page, std::mem::replace(&mut buffer, Vec::with_capacity(PAGE as usize)));
                    *page += 1;
                    if let Some(reader) = state.reader(id) {
                        reader.page = *page;
                    }
                    state.pages.contains_key(page)
                };
                self.changed.notify_waiters();
                if next_known || *page * PAGE >= self.size || !self.still_needed(id, *page * PAGE).await {
                    return Ok(());
                }
            }
        }
    }

    async fn still_needed(&self, id: u64, at: u64) -> bool {
        let wait = async {
            loop {
                let changed = self.changed.notified();
                tokio::pin!(changed);
                changed.as_mut().enable();
                match self.lock().reader(id) {
                    Some(reader) if reader.limit > at => return true,
                    Some(_) => {}
                    None => return false,
                }
                changed.await;
            }
        };
        timeout(IDLE, wait).await.unwrap_or(false)
    }
}

fn stalled() -> AppError {
    AppError::new(ErrorCode::Offline, "kết nối video bị ngắt")
}

#[cfg(test)]
mod tests {
    use futures::stream;

    use super::*;

    const SIZE: u64 = (64 << 20) + 777;

    fn byte(at: u64) -> u8 {
        (at % 251) as u8
    }

    fn expected(start: u64, len: u64) -> Vec<u8> {
        (start..(start + len).min(SIZE)).map(byte).collect()
    }

    /// Máy chủ giả trả từng mẩu 10 KB; `cut` là số mẩu trước khi đứt ở lần mở đầu tiên.
    fn video(cut: Option<usize>) -> (VideoStream, Arc<Mutex<Vec<u64>>>) {
        let opened = Arc::new(Mutex::new(Vec::new()));
        let log = opened.clone();
        let open = move |start: u64| {
            log.lock().unwrap().push(start);
            let cut = cut.filter(|_| log.lock().unwrap().len() == 1).unwrap_or(usize::MAX);
            let chunks = stream::iter((start..SIZE).step_by(10_000)).then(|at| async move {
                tokio::task::yield_now().await;
                Ok(expected(at, 10_000))
            });
            Box::pin(async move { Ok(chunks.take(cut).boxed()) }) as BoxFuture<'static, Result<Body>>
        };
        (VideoStream::new(SIZE, Box::new(open)), opened)
    }

    async fn read_all(video: &VideoStream, mut at: u64, end: u64) {
        while at < end {
            let bytes = video.read(at, 2 << 20).await.unwrap();
            assert!(!bytes.is_empty() && bytes == expected(at, bytes.len() as u64), "{at}");
            at += bytes.len() as u64;
        }
    }

    #[tokio::test]
    async fn playing_through_uses_one_connection() {
        let (video, opened) = video(None);
        for start in [0, 8, 20, PAGE - 4] {
            assert_eq!(video.read(start, 8).await.unwrap(), expected(start, 8));
        }
        read_all(&video, 0, SIZE).await;
        assert_eq!(*opened.lock().unwrap(), [0]);
        assert_eq!(video.read(SIZE, 5).await.unwrap(), Vec::<u8>::new());
        assert!(video.0.lock().pages.len() <= KEPT_PAGES);
    }

    #[tokio::test]
    async fn seeking_opens_only_where_needed() {
        let (video, opened) = video(None);
        assert_eq!(video.read(SIZE - 9, 9).await.unwrap(), expected(SIZE - 9, 9));
        read_all(&video, 0, 1 << 20).await;
        let far = 50 << 20;
        read_all(&video, far + 5, far + (1 << 20)).await;
        assert_eq!(*opened.lock().unwrap(), [SIZE / PAGE * PAGE, 0, far]);
        // Quay lại chỗ đã tải thì không hỏi mạng
        assert_eq!(video.read(100, 50).await.unwrap(), expected(100, 50));
        assert_eq!(opened.lock().unwrap().len(), 3);
    }

    #[tokio::test]
    async fn does_not_download_far_beyond_what_is_watched() {
        let (video, _) = video(None);
        video.read(0, 8).await.unwrap();
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(video.0.lock().pages.len() as u64 * PAGE <= AHEAD_OF_PROBE + 2 * PAGE);
        video.read(0, 1 << 20).await.unwrap();
        tokio::time::sleep(Duration::from_millis(500)).await;
        assert!(video.0.lock().pages.len() as u64 * PAGE <= AHEAD + (2 << 20));
    }

    #[tokio::test]
    async fn continues_after_a_dropped_connection() {
        let (video, opened) = video(Some(20));
        read_all(&video, 0, 1 << 20).await;
        assert_eq!(*opened.lock().unwrap(), [0, 3 * PAGE]);
    }

    #[tokio::test]
    async fn reports_errors_and_stops_when_closed() {
        let open = |_| Box::pin(async { Err(AppError::new(ErrorCode::NotFound, "mất")) }) as BoxFuture<'static, Result<Body>>;
        let missing = VideoStream::new(SIZE, Box::new(open));
        assert_eq!(missing.read(0, 8).await.unwrap_err().code, ErrorCode::NotFound);

        let open = |_| Box::pin(async { Ok(stream::pending().boxed()) }) as BoxFuture<'static, Result<Body>>;
        let silent = VideoStream::new(SIZE, Box::new(open));
        let (result, _) = tokio::join!(silent.read(0, 8), async {
            tokio::time::sleep(Duration::from_millis(20)).await;
            silent.close();
        });
        assert_eq!(result.unwrap_err().code, ErrorCode::PreviewCancelled);
        assert!(silent.0.lock().readers.is_empty());
    }
}
