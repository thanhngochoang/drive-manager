//! Lớp mỏng nối giao diện với Workspace; không chứa nghiệp vụ.
use std::sync::Arc;

use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::{
    analysis::{duplicates, files, folders, index, merging, selection},
    dto::*,
    error::{AppError, ErrorCode, Result},
    workspace::Workspace,
};

const MAX_PAGE: usize = 500;

fn report(channel: Channel<BatchProgress>) -> impl Fn(BatchProgress) + Send + Sync {
    move |progress| {
        let _ = channel.send(progress);
    }
}

#[tauri::command]
pub async fn get_session(workspace: State<'_, Arc<Workspace>>) -> Result<Session> {
    workspace.session().await
}

#[tauri::command]
pub async fn sign_in(app: AppHandle, workspace: State<'_, Arc<Workspace>>) -> Result<Account> {
    workspace.sign_in(|url| open(&app, url)).await
}

#[tauri::command]
pub async fn cancel_sign_in(workspace: State<'_, Arc<Workspace>>) -> Result<()> {
    workspace.cancel_sign_in();
    Ok(())
}

#[tauri::command]
pub async fn sign_out(workspace: State<'_, Arc<Workspace>>) -> Result<SignOutResult> {
    workspace.sign_out().await
}

#[tauri::command]
pub async fn start_scan(
    workspace: State<'_, Arc<Workspace>>,
    full: bool,
    on_progress: Channel<ScanProgress>,
) -> Result<Overview> {
    workspace
        .scan(full, move |progress| {
            let _ = on_progress.send(progress);
        })
        .await
}

#[tauri::command]
pub async fn cancel_scan(workspace: State<'_, Arc<Workspace>>) -> Result<()> {
    workspace.cancel_scan();
    Ok(())
}

#[tauri::command]
pub async fn get_overview(workspace: State<'_, Arc<Workspace>>) -> Result<Option<Overview>> {
    workspace.load_cache().await;
    match workspace.read(|data| Ok(data.overview())) {
        Err(error) if error.code == ErrorCode::NotScanned => Ok(None),
        result => result.map(Some),
    }
}

#[tauri::command]
pub async fn list_files(workspace: State<'_, Arc<Workspace>>, query: FileQuery) -> Result<Page<DriveItem>> {
    let query = FileQuery { limit: query.limit.min(MAX_PAGE), ..query };
    workspace.read(|data| Ok(files::list(&data.index, &query)))
}

#[tauri::command]
pub async fn list_folder(
    workspace: State<'_, Arc<Workspace>>,
    folder_id: String,
    sort_by: SortKey,
    descending: bool,
    offset: usize,
    limit: usize,
) -> Result<FolderView> {
    let sort = folders::Sort { key: sort_by, descending };
    workspace.read(|data| {
        folders::view(&data.index, &folder_id, sort, offset, limit.min(MAX_PAGE))
            .ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy folder"))
    })
}

#[tauri::command]
pub async fn search_folder(
    workspace: State<'_, Arc<Workspace>>,
    folder_id: String,
    search: String,
    sort_by: SortKey,
    descending: bool,
    offset: usize,
    limit: usize,
) -> Result<FolderView> {
    let sort = folders::Sort { key: sort_by, descending };
    workspace.read(|data| {
        folders::search(&data.index, &folder_id, &search, sort, offset, limit.min(MAX_PAGE))
            .ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy folder"))
    })
}

#[tauri::command]
pub async fn list_subfolders(
    workspace: State<'_, Arc<Workspace>>,
    folder_id: String,
    offset: usize,
    limit: usize,
) -> Result<FolderView> {
    workspace.read(|data| {
        folders::subfolders(&data.index, &folder_id, offset, limit.min(MAX_PAGE))
            .ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy folder"))
    })
}

#[tauri::command]
pub async fn list_duplicates(workspace: State<'_, Arc<Workspace>>, offset: usize, limit: usize) -> Result<DuplicatePage> {
    workspace.read(|data| Ok(duplicates::list(&data.index, offset, limit.min(MAX_PAGE))))
}

#[tauri::command]
pub async fn list_trash(workspace: State<'_, Arc<Workspace>>, offset: usize, limit: usize) -> Result<Page<DriveItem>> {
    workspace.read(|data| Ok(files::list_trash(&data.index, offset, limit.min(MAX_PAGE))))
}

#[tauri::command]
pub async fn list_trash_folder(
    workspace: State<'_, Arc<Workspace>>,
    folder_id: String,
    offset: usize,
    limit: usize,
) -> Result<FolderView> {
    workspace.read(|data| {
        folders::trashed(&data.index, &folder_id, offset, limit.min(MAX_PAGE))
            .ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy folder trong thùng rác"))
    })
}

#[tauri::command]
pub async fn preview_file(workspace: State<'_, Arc<Workspace>>, id: String) -> Result<Preview> {
    workspace.preview(&id).await
}

#[tauri::command]
pub async fn get_item_details(workspace: State<'_, Arc<Workspace>>, id: String) -> Result<ItemDetails> {
    workspace.details(&id).await
}

#[tauri::command]
pub async fn get_large_image(workspace: State<'_, Arc<Workspace>>, id: String) -> Result<Option<String>> {
    workspace.large_image(&id).await
}

#[tauri::command]
pub async fn get_video_poster(workspace: State<'_, Arc<Workspace>>, id: String) -> Result<Option<String>> {
    workspace.video_poster(&id).await
}

#[tauri::command]
pub async fn get_thumbnail(workspace: State<'_, Arc<Workspace>>, id: String) -> Result<Option<String>> {
    workspace.thumbnail(&id).await
}

#[tauri::command]
pub async fn cancel_preview(workspace: State<'_, Arc<Workspace>>) -> Result<()> {
    workspace.cancel_preview();
    Ok(())
}

#[tauri::command]
pub async fn move_items(
    workspace: State<'_, Arc<Workspace>>,
    ids: Vec<String>,
    folder_id: String,
    on_progress: Channel<BatchProgress>,
) -> Result<BatchResult> {
    workspace.move_to(&ids, &folder_id, report(on_progress)).await
}

#[tauri::command]
pub async fn list_same_name_folders(workspace: State<'_, Arc<Workspace>>) -> Result<Vec<DuplicateGroup>> {
    workspace.read(|data| Ok(merging::same_name_groups(&data.index)))
}

#[tauri::command]
pub async fn preview_merge(workspace: State<'_, Arc<Workspace>>, targets: Vec<MergeTarget>) -> Result<MergePreview> {
    workspace.preview_merge(&targets)
}

#[tauri::command]
pub async fn merge_folders(
    workspace: State<'_, Arc<Workspace>>,
    targets: Vec<MergeTarget>,
    on_progress: Channel<BatchProgress>,
) -> Result<BatchResult> {
    workspace.merge_folders(&targets, report(on_progress)).await
}

#[tauri::command]
pub async fn rename_item(workspace: State<'_, Arc<Workspace>>, id: String, name: String) -> Result<DriveItem> {
    workspace.rename(&id, &name).await
}

#[tauri::command]
pub async fn create_folder(workspace: State<'_, Arc<Workspace>>, parent_id: String, name: String) -> Result<DriveItem> {
    workspace.create_folder(&parent_id, &name).await
}

#[tauri::command]
pub async fn get_log(workspace: State<'_, Arc<Workspace>>) -> Result<Vec<LogEntry>> {
    workspace.log()
}

#[tauri::command]
pub async fn clear_log(workspace: State<'_, Arc<Workspace>>) -> Result<()> {
    workspace.clear_log()
}

#[tauri::command]
pub async fn preview_trash(workspace: State<'_, Arc<Workspace>>, ids: Vec<String>) -> Result<TrashPreview> {
    workspace.read(|data| selection::preview(&data.index, &ids))
}

#[tauri::command]
pub async fn trash_items(
    workspace: State<'_, Arc<Workspace>>,
    ids: Vec<String>,
    on_progress: Channel<BatchProgress>,
) -> Result<BatchResult> {
    workspace.trash(&ids, report(on_progress)).await
}

#[tauri::command]
pub async fn trash_duplicates(
    workspace: State<'_, Arc<Workspace>>,
    selections: Vec<DuplicateSelection>,
    on_progress: Channel<BatchProgress>,
) -> Result<BatchResult> {
    workspace.trash_duplicates(&selections, report(on_progress)).await
}

#[tauri::command]
pub async fn restore_items(
    workspace: State<'_, Arc<Workspace>>,
    ids: Vec<String>,
    on_progress: Channel<BatchProgress>,
) -> Result<BatchResult> {
    workspace.restore(&ids, report(on_progress)).await
}

#[tauri::command]
pub async fn empty_trash(workspace: State<'_, Arc<Workspace>>) -> Result<()> {
    workspace.empty_trash().await
}

#[tauri::command]
pub async fn open_in_drive(app: AppHandle, workspace: State<'_, Arc<Workspace>>, id: String) -> Result<()> {
    if id == index::ROOT || id == index::OUTSIDE {
        return open(&app, "https://drive.google.com/drive/my-drive");
    }
    let link = workspace.read(|data| {
        let file = data.index.get(&id).ok_or_else(|| AppError::new(ErrorCode::NotFound, "không tìm thấy mục"))?;
        Ok(file.web_view_link.clone())
    })?;
    match link.filter(|link| is_google(link)) {
        Some(link) => open(&app, &link),
        None => Err(AppError::new(ErrorCode::NotFound, "mục không có liên kết")),
    }
}

fn is_google(link: &str) -> bool {
    url::Url::parse(link)
        .is_ok_and(|u| u.scheme() == "https" && u.host_str().is_some_and(|h| h.ends_with(".google.com")))
}

fn open(app: &AppHandle, url: &str) -> Result<()> {
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|_| AppError::new(ErrorCode::Unknown, "không mở được trình duyệt"))
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_google_links_are_opened() {
        assert!(super::is_google("https://docs.google.com/document/d/1"));
        for bad in ["http://drive.google.com", "https://evilgoogle.com", "file:///etc/passwd", "https://google.com.evil.io"] {
            assert!(!super::is_google(bad), "{bad}");
        }
    }
}
