//! Nút lùi, tiến trên chuột và thao tác vuốt trên touchpad.
//! WebView của macOS báo nút lùi như nút giữa và báo vuốt như cuộn ngang, nên phải nghe từ hệ thống.
mod swipe;

use std::{
    cell::Cell,
    ptr::{null_mut, NonNull},
};

use block2::RcBlock;
use objc2_app_kit::{NSEvent, NSEventMask, NSEventPhase, NSEventType};
use tauri::{AppHandle, Emitter};

use swipe::{Phase, Swipe};

const MOUSE_NAVIGATE: &str = "mouse-navigate";
/// Tách riêng vì giao diện vẽ mũi tên theo ngón tay, và bỏ qua khi đang cuộn ngang nội dung
const SWIPE: &str = "swipe";
const BACK: isize = 3;
const FORWARD: isize = 4;

pub fn listen(app: AppHandle) {
    let gesture = Cell::new(Swipe::default());
    let handler = RcBlock::new(move |event: NonNull<NSEvent>| -> *mut NSEvent {
        // SAFETY: AppKit giữ sự kiện sống trong lúc gọi hàm này
        let input = unsafe { event.as_ref() };
        let kind = input.r#type();
        if kind == NSEventType::ScrollWheel {
            let mut current = gesture.get();
            let step = current.track(phase(input), input.scrollingDeltaX(), input.scrollingDeltaY());
            gesture.set(current);
            // Tôn trọng lựa chọn "Vuốt giữa các trang" trong Cài đặt hệ thống
            if let Some(step) = step.filter(|_| NSEvent::isSwipeTrackingFromScrollEventsEnabled()) {
                let _ = app.emit(SWIPE, step);
            }
            return event.as_ptr();
        }
        let step = if kind == NSEventType::Swipe {
            // Vuốt ba ngón, hoặc trình điều khiển chuột gửi thay cho nút
            match input.deltaX() {
                x if x > 0.0 => "back",
                x if x < 0.0 => "forward",
                _ => return event.as_ptr(),
            }
        } else {
            match input.buttonNumber() {
                BACK => "back",
                FORWARD => "forward",
                _ => return event.as_ptr(),
            }
        };
        if kind != NSEventType::OtherMouseDown {
            let _ = app.emit(MOUSE_NAVIGATE, step);
        }
        null_mut()
    });
    let mask = NSEventMask::OtherMouseDown | NSEventMask::OtherMouseUp | NSEventMask::Swipe | NSEventMask::ScrollWheel;
    // SAFETY: handler trả về đúng sự kiện nhận được hoặc null, như AppKit yêu cầu
    let monitor = unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(mask, &handler) };
    // Nghe suốt vòng đời app
    std::mem::forget(monitor);
}

fn phase(event: &NSEvent) -> Phase {
    match event.phase() {
        NSEventPhase::Began => Phase::Began,
        NSEventPhase::Changed | NSEventPhase::Stationary => Phase::Changed,
        NSEventPhase::Ended => Phase::Ended,
        _ => Phase::Other,
    }
}
