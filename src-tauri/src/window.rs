//! Sự kiện cửa sổ: kéo thả file để tải lên, và chặn hoặc nhắc khi đóng app lúc đang có việc dở.
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

use tauri::{DragDropEvent, Emitter, Manager, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

use crate::{dto::FileDrag, workspace::Workspace};

const FILE_DRAG: &str = "file-drag";

/// Đang hiện hộp thoại hỏi hoặc báo khi đóng app
static ASKING: AtomicBool = AtomicBool::new(false);

pub fn on_event(window: &Window, event: &WindowEvent) {
    // Cửa sổ được tạo trước khi app khởi động xong, nên có thể chưa có Workspace
    let Some(workspace) = window.try_state::<Arc<Workspace>>() else { return };
    match event {
        WindowEvent::DragDrop(drag) => {
            let drag = match drag {
                DragDropEvent::Enter { paths, .. } if !paths.is_empty() => FileDrag::Enter { count: paths.len() },
                DragDropEvent::Drop { paths, .. } if !paths.is_empty() => {
                    FileDrag::Drop { draft: workspace.draft_upload(paths.clone()) }
                }
                DragDropEvent::Leave => FileDrag::Leave,
                _ => return,
            };
            let _ = window.emit(FILE_DRAG, drag);
        }
        WindowEvent::CloseRequested { api, .. } if !may_close(window) => api.prevent_close(),
        _ => {}
    }
}

/// Trả false và báo cho người dùng khi đang có việc dở. Dùng chung cho nút đóng cửa sổ và lệnh thoát của hệ thống.
pub fn may_close(window: &Window) -> bool {
    let Some(workspace) = window.try_state::<Arc<Workspace>>() else { return true };
    let workspace = workspace.inner().clone();
    if !workspace.is_working() && !workspace.has_active_transfers() {
        return true;
    }
    // Bấm đóng nhiều lần thì chỉ hiện một hộp thoại
    if ASKING.swap(true, Ordering::Relaxed) {
        return false;
    }
    let dialog = window.dialog();
    if workspace.is_working() {
        dialog
            .message("App đang di chuyển, xoá hoặc khôi phục file. Đóng lúc này sẽ để việc đó dở dang. Hãy đợi xong rồi đóng.")
            .title("Đang có việc dở, chưa đóng được")
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::OkCustom("Đã hiểu".into()))
            .show(|_| ASKING.store(false, Ordering::Relaxed));
        return false;
    }
    let target = window.clone();
    dialog
        .message("Đóng ứng dụng sẽ dừng các file đang tải dở.")
        .title("Đang tải file")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom("Vẫn đóng".into(), "Tiếp tục tải".into()))
        .show(move |close| {
            ASKING.store(false, Ordering::Relaxed);
            // Người dùng có thể đã bắt đầu việc khác trong lúc hộp thoại còn mở
            if close && !workspace.is_working() {
                let _ = target.destroy();
            }
        });
    false
}
