//! Lệnh tải xuống, tải lên. Người dùng chọn đường dẫn trong hộp thoại hệ thống; giao diện không gửi đường dẫn.
use std::{path::PathBuf, sync::Arc};

use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

use crate::{
    dto::{ConflictPolicy, Transfer, UploadDraft},
    error::{AppError, ErrorCode, Result},
    settings::Settings,
    workspace::Workspace,
};

/// Lưu thẳng vào thư mục tải về. Trả về số mục bỏ qua vì đang tải hoặc đã tải rồi.
#[tauri::command]
pub async fn download_items(
    settings: State<'_, Settings>,
    workspace: State<'_, Arc<Workspace>>,
    ids: Vec<String>,
) -> Result<usize> {
    workspace.download(&ids, &settings.ready_download_folder()?)
}

#[tauri::command]
pub async fn get_download_folder(settings: State<'_, Settings>) -> Result<String> {
    Ok(settings.download_folder().display().to_string())
}

/// Trả về thư mục đang dùng, kể cả khi người dùng đóng hộp thoại mà không đổi.
#[tauri::command]
pub async fn pick_download_folder(
    app: AppHandle,
    settings: State<'_, Settings>,
    workspace: State<'_, Arc<Workspace>>,
) -> Result<String> {
    if let Some(_picking) = workspace.begin_pick() {
        let (sender, picked) = oneshot::channel();
        let dialog = app.dialog().file().set_title("Chọn thư mục tải về").set_can_create_directories(true);
        dialog.set_directory(settings.download_folder()).pick_folder(|folder| {
            let _ = sender.send(folder);
        });
        if let Some(folder) = picked.await.ok().flatten().and_then(to_path) {
            settings.set_download_folder(&folder)?;
        }
    }
    get_download_folder(settings).await
}

#[tauri::command]
pub async fn pick_upload(
    app: AppHandle,
    workspace: State<'_, Arc<Workspace>>,
    folders: bool,
) -> Result<Option<UploadDraft>> {
    let Some(_picking) = workspace.begin_pick() else { return Ok(None) };
    let (sender, picked) = oneshot::channel();
    let done = |paths| {
        let _ = sender.send(paths);
    };
    let dialog = app.dialog().file().set_title("Chọn mục để tải lên");
    if folders { dialog.pick_folders(done) } else { dialog.pick_files(done) }
    let paths: Vec<_> = picked.await.ok().flatten().unwrap_or_default().into_iter().filter_map(to_path).collect();
    Ok((!paths.is_empty()).then(|| workspace.draft_upload(paths)))
}

#[tauri::command]
pub async fn start_upload(
    workspace: State<'_, Arc<Workspace>>,
    draft_id: u32,
    folder_id: String,
    policy: ConflictPolicy,
) -> Result<()> {
    workspace.upload(draft_id, &folder_id, policy)
}

#[tauri::command]
pub async fn watch_transfers(workspace: State<'_, Arc<Workspace>>, on_change: Channel<Vec<Transfer>>) -> Result<()> {
    workspace
        .watch_transfers(move |transfers| {
            let _ = on_change.send(transfers);
        })
        .await;
    Ok(())
}

#[tauri::command]
pub async fn cancel_transfer(workspace: State<'_, Arc<Workspace>>, id: u32) -> Result<()> {
    workspace.cancel_transfer(id);
    Ok(())
}

#[tauri::command]
pub async fn retry_transfer(workspace: State<'_, Arc<Workspace>>, id: u32) -> Result<()> {
    workspace.retry_transfer(id);
    Ok(())
}

#[tauri::command]
pub async fn clear_transfers(workspace: State<'_, Arc<Workspace>>) -> Result<()> {
    workspace.clear_transfers();
    Ok(())
}

#[tauri::command]
pub async fn reveal_transfer(app: AppHandle, workspace: State<'_, Arc<Workspace>>, id: u32) -> Result<()> {
    let missing = || AppError::new(ErrorCode::LocalFile, "không còn file trên máy");
    let path = workspace.saved_at(id).filter(|path| path.exists()).ok_or_else(missing)?;
    app.opener().reveal_item_in_dir(path).map_err(|_| missing())
}

fn to_path(path: FilePath) -> Option<PathBuf> {
    path.into_path().ok()
}
