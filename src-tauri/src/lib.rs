mod analysis;
mod auth;
mod commands;
mod drive;
#[cfg(target_os = "macos")]
mod mouse;
mod dto;
mod error;
mod media;
mod preview;
#[cfg(target_os = "macos")]
mod quit;
mod settings;
mod transfer;
mod transfer_commands;
mod window;
mod workspace;

use std::sync::Arc;

use tauri::Manager;

use auth::{oauth::OAuthConfig, token_store::OsVault};
use drive::client::DRIVE_API;
use settings::Settings;
use workspace::Workspace;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .register_asynchronous_uri_scheme_protocol(media::SCHEME, media::serve)
        .on_window_event(window::on_event)
        .setup(|app| {
            let session_file = app.path().app_local_data_dir()?.join("session.enc");
            // Máy không có thư mục Downloads thì dùng thư mục chính của người dùng
            let downloads = app.path().download_dir().or_else(|_| app.path().home_dir())?;
            app.manage(Settings::load(app.path().app_local_data_dir()?.join("settings.json"), downloads));
            app.manage(Arc::new(Workspace::new(
                drive::http::secure()?,
                OAuthConfig::from_build(),
                DRIVE_API,
                session_file,
                Box::new(OsVault),
            )));
            #[cfg(target_os = "macos")]
            {
                mouse::listen(app.handle().clone());
                quit::listen(app.handle().clone());
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_session,
            commands::sign_in,
            commands::cancel_sign_in,
            commands::sign_out,
            commands::start_scan,
            commands::cancel_scan,
            commands::get_overview,
            commands::list_files,
            commands::list_folder,
            commands::search_folder,
            commands::list_subfolders,
            commands::list_duplicates,
            commands::list_trash,
            commands::list_trash_folder,
            commands::preview_file,
            commands::get_item_details,
            commands::get_video_poster,
            commands::get_large_image,
            commands::get_thumbnail,
            commands::cancel_preview,
            commands::move_items,
            commands::list_same_name_folders,
            commands::preview_merge,
            commands::merge_folders,
            commands::rename_item,
            commands::create_folder,
            commands::get_log,
            commands::clear_log,
            commands::preview_trash,
            commands::trash_items,
            commands::trash_duplicates,
            commands::restore_items,
            commands::empty_trash,
            commands::open_in_drive,
            transfer_commands::download_items,
            transfer_commands::get_download_folder,
            transfer_commands::pick_download_folder,
            transfer_commands::pick_upload,
            transfer_commands::start_upload,
            transfer_commands::watch_transfers,
            transfer_commands::cancel_transfer,
            transfer_commands::retry_transfer,
            transfer_commands::clear_transfers,
            transfer_commands::reveal_transfer,
        ])
        .run(tauri::generate_context!())
        .expect("không khởi động được Drive Manager");
}
