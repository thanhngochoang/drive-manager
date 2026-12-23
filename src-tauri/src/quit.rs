//! Hỏi app trước khi macOS thoát.
//! Cmd+Q, Thoát từ Dock và đăng xuất khỏi máy không đi qua sự kiện đóng cửa sổ của Tauri, nên phải nghe từ hệ thống.
use std::sync::OnceLock;

use objc2::{
    class, ffi, msg_send,
    runtime::{AnyObject, Imp, Sel},
    sel,
};
use tauri::{AppHandle, Manager};

use crate::window;

const CANCEL: usize = 0;
const NOW: usize = 1;

static APP: OnceLock<AppHandle> = OnceLock::new();

extern "C-unwind" fn should_terminate(_: *mut AnyObject, _: Sel, _: *mut AnyObject) -> usize {
    let window = APP.get().and_then(|app| app.webview_windows().into_values().next());
    match window {
        Some(window) if !window::may_close(&window.as_ref().window()) => CANCEL,
        _ => NOW,
    }
}

/// Phải gọi trên luồng chính, sau khi app đã khởi động.
pub fn listen(app: AppHandle) {
    if APP.set(app).is_err() {
        return;
    }
    // SAFETY: chạy trên luồng chính; hàm thêm vào có đúng kiểu của applicationShouldTerminate: (NSUInteger, một tham số đối tượng)
    let added = unsafe {
        let shared: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let delegate: *mut AnyObject = msg_send![shared, delegate];
        let Some(delegate) = delegate.as_ref() else { return };
        let handler: extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize = should_terminate;
        ffi::class_addMethod(
            (delegate.class() as *const objc2::runtime::AnyClass).cast_mut(),
            sel!(applicationShouldTerminate:),
            std::mem::transmute::<extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize, Imp>(handler),
            c"Q@:@".as_ptr(),
        )
    };
    debug_assert!(added.as_bool(), "Tauri đã tự xử lý việc thoát, cần xem lại quit.rs");
}
