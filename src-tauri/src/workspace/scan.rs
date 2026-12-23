use std::{
    collections::{HashMap, VecDeque},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use futures::{stream::FuturesUnordered, StreamExt};
use time::{format_description::well_known::Rfc3339, Date, Month, OffsetDateTime};

use super::{ScanData, Workspace};
use crate::{
    analysis::index::Index,
    drive::{client::DriveClient, models::DriveFile},
    dto::{Overview, Quota, ScanProgress},
    error::{AppError, ErrorCode, Result},
};

/// Số trang tải cùng lúc trong lần quét đầy đủ.
const PARALLEL: usize = 8;
const FIRST_YEAR: i32 = 2005;
const SPLIT_INTO: i64 = 4;
const SHORTEST_SPLIT: i64 = 10 * 60;

impl Workspace {
    /// Đã có kết quả thì chỉ hỏi phần thay đổi; chưa có hoặc `full` thì đọc lại toàn bộ.
    /// Lỗi hoặc huỷ thì giữ kết quả trước đó.
    pub async fn scan(&self, full: bool, on_progress: impl Fn(ScanProgress) + Send) -> Result<Overview> {
        let work = async {
            let _busy = self.busy.lock().await;
            let client = self.client()?;
            let token = self.read(|data| Ok(data.change_token.clone())).ok().filter(|_| !full);
            let updated = match token {
                Some(token) => self.update(&client, token, &on_progress).await?,
                None => false,
            };
            if !updated {
                self.set_data(Some(read_all(&client, &on_progress).await?));
            }
            self.save_cache().await;
            self.read(|data| Ok(data.overview()))
        };
        self.scanning
            .run(work)
            .await
            .unwrap_or_else(|| Err(AppError::new(ErrorCode::ScanCancelled, "đã huỷ quét")))
    }

    pub fn cancel_scan(&self) {
        self.scanning.cancel();
    }

    /// Trả false nếu Drive không còn nhận mốc cũ, khi đó phải đọc lại toàn bộ.
    async fn update(&self, client: &DriveClient, token: String, on_progress: &impl Fn(ScanProgress)) -> Result<bool> {
        let (changes, quota) = tokio::join!(read_changes(client, token, on_progress), client.about());
        let changes = match changes {
            Err(error) if matches!(error.code, ErrorCode::Unknown | ErrorCode::BadRequest | ErrorCode::NotFound) => return Ok(false),
            changes => changes?,
        };
        let (_, quota) = quota?;
        self.change(|data| {
            if !changes.latest.is_empty() {
                let (kept, gone): (Vec<_>, Vec<_>) = changes.latest.into_iter().partition(|(_, file)| file.is_some());
                let gone: Vec<_> = gone.into_iter().map(|(id, _)| id).collect();
                data.index.apply(kept.into_iter().filter_map(|(_, file)| file).collect(), &gone);
            }
            data.quota = quota;
            data.change_token = changes.token;
            data.updated_at = Some(now().as_millis() as i64);
        });
        Ok(true)
    }
}

struct Changes {
    /// Trạng thái mới nhất của từng mục; None là không còn thuộc về người dùng
    latest: HashMap<String, Option<DriveFile>>,
    token: String,
}

async fn read_changes(client: &DriveClient, mut token: String, on_progress: &impl Fn(ScanProgress)) -> Result<Changes> {
    let mut latest = HashMap::new();
    loop {
        let page = client.changes(&token).await?;
        for change in page.changes {
            let Some(id) = change.file_id else { continue };
            let file = change.file.filter(|file| !change.removed && file.owned_by_me);
            latest.insert(id, file);
        }
        on_progress(ScanProgress { items: latest.len(), bytes: 0 });
        match (page.next_page_token, page.new_start_page_token) {
            (Some(next), _) => token = next,
            (None, Some(token)) => return Ok(Changes { latest, token }),
            (None, None) => return Err(AppError::new(ErrorCode::Unknown, "Drive không trả mốc thay đổi")),
        }
    }
}

async fn read_all(client: &DriveClient, on_progress: &impl Fn(ScanProgress)) -> Result<ScanData> {
    // Lấy mốc trước khi đọc, để thay đổi trong lúc đọc không bị bỏ sót ở lần sau.
    let ((_, quota), root_id, change_token) =
        tokio::try_join!(client.about(), client.root_id(), client.change_token())?;
    let quota: Quota = quota;
    let files = read_files(client, on_progress).await?;
    Ok(ScanData { index: Index::new(root_id, files), quota, change_token, updated_at: Some(now().as_millis() as i64) })
}

pub(super) fn now() -> Duration {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
}

/// Drive chỉ cho đọc trang sau khi có trang trước, nên chia theo ngày tạo để đọc nhiều phần cùng lúc.
/// Ngày tạo không đổi, vì vậy mỗi mục thuộc đúng một phần.
async fn read_files(client: &DriveClient, on_progress: &impl Fn(ScanProgress)) -> Result<Vec<DriveFile>> {
    let mut waiting = VecDeque::from([(Period::default(), None)]);
    let mut running = FuturesUnordered::new();
    let mut files = Vec::new();
    let mut progress = ScanProgress::default();
    loop {
        while running.len() < PARALLEL {
            let Some((period, token)) = waiting.pop_front() else { break };
            running.push(async move {
                let page = client.list_owned(&period.filter(), token.as_deref()).await;
                (period, token.is_none(), page)
            });
        }
        let Some((period, first_page, page)) = running.next().await else { return Ok(files) };
        let page = page?;
        if let Some(next) = page.next_page_token {
            let parts = if first_page { period.split() } else { Vec::new() };
            if !parts.is_empty() {
                // Các phần nhỏ sẽ đọc lại trang này
                waiting.extend(parts.into_iter().map(|part| (part, None)));
                continue;
            }
            waiting.push_front((period, Some(next)));
        }
        progress.items += page.files.len();
        progress.bytes += page.files.iter().map(|f| f.quota_bytes_used).sum::<u64>();
        on_progress(progress.clone());
        files.extend(page.files);
    }
}

/// Khoảng ngày tạo [from, to), tính bằng giây Unix; thiếu một đầu nghĩa là không giới hạn.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
struct Period {
    from: Option<i64>,
    to: Option<i64>,
}

impl Period {
    fn filter(&self) -> String {
        let bound = |operator: &str, at: Option<i64>| {
            at.and_then(|at| OffsetDateTime::from_unix_timestamp(at).ok()?.format(&Rfc3339).ok())
                .map(|at| format!(" and createdTime {operator} '{at}'"))
                .unwrap_or_default()
        };
        bound(">=", self.from) + &bound("<", self.to)
    }

    /// Rỗng nếu không chia nhỏ hơn được nữa.
    fn split(&self) -> Vec<Self> {
        let between = |bounds: Vec<i64>| -> Vec<Self> {
            bounds.windows(2).map(|pair| Self { from: Some(pair[0]), to: Some(pair[1]) }).collect()
        };
        match (self.from, self.to) {
            (None, None) => {
                let now = now().as_secs() as i64;
                let this_year = OffsetDateTime::from_unix_timestamp(now).map_or(FIRST_YEAR, |t| t.year());
                let years: Vec<_> = (FIRST_YEAR..=this_year + 1).map(start_of_year).collect();
                let (first, last) = (years.first().copied(), years.last().copied());
                let mut parts = between(years);
                parts.reverse(); // Năm gần đây thường nhiều file nhất
                parts.extend([Self { from: None, to: first }, Self { from: last, to: None }]);
                parts
            }
            (Some(from), Some(to)) if to - from >= SHORTEST_SPLIT * SPLIT_INTO => {
                between((0..=SPLIT_INTO).map(|i| from + (to - from) * i / SPLIT_INTO).collect())
            }
            _ => Vec::new(),
        }
    }
}

fn start_of_year(year: i32) -> i64 {
    Date::from_calendar_date(year, Month::January, 1).map_or(0, |date| date.midnight().assume_utc().unix_timestamp())
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use serde_json::json;
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::workspace::testing::workspace;

    fn ok(body: serde_json::Value) -> ResponseTemplate {
        ResponseTemplate::new(200).set_body_json(body)
    }

    async fn server() -> MockServer {
        let server = MockServer::start().await;
        for (at, body) in [
            ("/token", json!({"access_token": "a", "expires_in": 3600})),
            ("/about", json!({"storageQuota": {"limit": "1000", "usage": "60", "usageInDrive": "50"}})),
            ("/files/root", json!({"id": "R"})),
            ("/changes/startPageToken", json!({"startPageToken": "t1"})),
        ] {
            Mock::given(path(at)).respond_with(ok(body)).mount(&server).await;
        }
        server
    }

    /// Drive giả: lọc theo ngày tạo như Google và chỉ trả `page` mục mỗi lần.
    struct Listing {
        files: Vec<(String, i64)>,
        page: usize,
    }

    impl wiremock::Respond for Listing {
        fn respond(&self, request: &wiremock::Request) -> ResponseTemplate {
            let param = |name: &str| request.url.query_pairs().find(|(k, _)| k == name).map(|(_, v)| v.into_owned());
            let query = param("q").unwrap();
            assert!(query.starts_with("'me' in owners"));
            let time = |at: i64| OffsetDateTime::from_unix_timestamp(at).unwrap().format(&Rfc3339).unwrap();
            let bound = |operator: &str| {
                query.split_once(&format!("createdTime {operator} '")).map(|(_, rest)| rest.split('\'').next().unwrap().to_owned())
            };
            let (from, to) = (bound(">="), bound("<"));
            let matching: Vec<_> = self.files.iter()
                .filter(|(_, at)| from.as_ref().is_none_or(|from| time(*at) >= *from) && to.as_ref().is_none_or(|to| time(*at) < *to))
                .collect();
            let start: usize = param("pageToken").map_or(0, |token| token.parse().unwrap());
            let end = matching.len().min(start + self.page);
            let files: Vec<_> = matching[start..end].iter()
                .map(|(id, _)| json!({"id": id, "parents": ["R"], "quotaBytesUsed": "10"})).collect();
            let next = (end < matching.len()).then(|| end.to_string());
            ok(json!({"files": files, "nextPageToken": next}))
        }
    }

    async fn scan_all(files: Vec<(String, i64)>) -> (usize, usize) {
        let server = server().await;
        let count = files.len();
        Mock::given(path("/files")).respond_with(Listing { files, page: 10 }).mount(&server).await;
        let (workspace, _dir) = workspace(&server.uri());
        let seen = Mutex::new(ScanProgress::default());
        let overview = workspace.scan(false, |p| *seen.lock().unwrap() = p).await.unwrap();
        assert_eq!((overview.file_count, overview.files_size), (count, count as u64 * 10));
        assert_eq!(seen.lock().unwrap().items, count);
        let requests = server.received_requests().await.unwrap().iter().filter(|r| r.url.path() == "/files").count();
        (requests, count)
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn reads_every_file_exactly_once_in_parallel_parts() {
        assert_eq!(scan_all((0..9).map(|i| (format!("f{i}"), i)).collect()).await.0, 1);
        // Trải nhiều năm, kể cả trước 2005 và trong tương lai
        scan_all((0..400).map(|i| (format!("f{i}"), i * 90 * 86_400 / 10)).chain([("future".into(), 9_000_000_000)]).collect()).await;
        // Tất cả được tạo cùng một giây thì không chia được, vẫn đọc theo từng trang
        scan_all((0..55).map(|i| (format!("f{i}"), 1_700_000_000)).collect()).await;
    }

    #[test]
    fn periods_cover_all_time_without_overlap() {
        let mut parts = Period::default().split();
        parts.sort_by_key(|p| p.from);
        assert_eq!((parts[0].from, parts.last().unwrap().to), (None, None));
        assert!(parts.windows(2).all(|pair| pair[0].to == pair[1].from));
        assert_eq!(parts[1].filter(), " and createdTime >= '2005-01-01T00:00:00Z' and createdTime < '2006-01-01T00:00:00Z'");
        let year = parts[1].split();
        assert_eq!((year[0].from, year[3].to), (parts[1].from, parts[1].to));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn next_start_uses_saved_result_and_asks_only_for_changes() {
        let server = server().await;
        Mock::given(path("/files")).respond_with(Listing { files: vec![("a".into(), 1), ("b".into(), 2)], page: 10 })
            .expect(1).mount(&server).await;
        Mock::given(path("/changes")).and(query_param("pageToken", "t1")).respond_with(ok(json!({
            "newStartPageToken": "t2",
            "changes": [
                {"fileId": "a", "removed": true},
                {"fileId": "c", "file": {"id": "c", "parents": ["R"], "quotaBytesUsed": "7", "ownedByMe": true}},
                {"fileId": "x", "file": {"id": "x", "parents": ["R"], "quotaBytesUsed": "99", "ownedByMe": false}}
            ]
        }))).expect(1).mount(&server).await;
        Mock::given(path("/changes")).and(query_param("pageToken", "t2"))
            .respond_with(ok(json!({"newStartPageToken": "t2"}))).expect(1).mount(&server).await;
        let (workspace, _dir) = workspace(&server.uri());
        workspace.scan(false, |_| ()).await.unwrap();

        let first = workspace.read(|d| Ok(d.overview().updated_at)).unwrap();
        assert!(first.is_some());
        workspace.set_data(None); // Như khi mở lại app
        workspace.load_cache().await;
        let saved = workspace.read(|d| Ok(d.overview())).unwrap();
        assert_eq!((saved.files_size, saved.updated_at), (20, first));
        let overview = workspace.scan(false, |_| ()).await.unwrap();
        assert_eq!((overview.file_count, overview.files_size), (2, 17));
        assert!(overview.updated_at >= first);
        assert_eq!(workspace.scan(false, |_| ()).await.unwrap().files_size, 17);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn rejected_change_token_falls_back_to_full_scan() {
        let server = server().await;
        Mock::given(path("/files")).respond_with(Listing { files: vec![("a".into(), 1)], page: 10 }).expect(2).mount(&server).await;
        Mock::given(path("/changes")).respond_with(ResponseTemplate::new(400)).expect(1).mount(&server).await;
        let (workspace, _dir) = workspace(&server.uri());
        workspace.scan(false, |_| ()).await.unwrap();
        assert_eq!(workspace.scan(false, |_| ()).await.unwrap().file_count, 1);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn cancel_keeps_previous_result() {
        let server = server().await;
        Mock::given(path("/files")).respond_with(ok(json!({"files": [{"id": "a"}]}))).up_to_n_times(1).mount(&server).await;
        Mock::given(path("/files")).respond_with(ok(json!({"files": []})).set_delay(Duration::from_secs(30))).mount(&server).await;
        let (workspace, _dir) = workspace(&server.uri());
        workspace.scan(true, |_| ()).await.unwrap();
        let (result, _) = tokio::join!(workspace.scan(true, |_| ()), async {
            tokio::time::sleep(Duration::from_millis(100)).await;
            workspace.cancel_scan();
        });
        assert_eq!(result.unwrap_err().code, ErrorCode::ScanCancelled);
        assert_eq!(workspace.read(|d| Ok(d.overview().file_count)).unwrap(), 1);
    }
}
