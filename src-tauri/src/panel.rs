//! The quick window behaves like Spotlight: it takes the keyboard, but the program in front stays
//! in front, plumari's own main window does not jump forward, and closing it gives the keyboard back.
//! macOS only offers this for an NSPanel, so the window becomes one.

use objc2::{define_class, runtime::AnyObject, ClassType, MainThreadOnly};
use objc2_app_kit::{NSPanel, NSWindow, NSWindowStyleMask};
use tauri::WebviewWindow;

define_class!(
    // SAFETY: only answers two questions, and has no fields, so it fits any window object.
    #[unsafe(super(NSPanel))]
    #[thread_kind = MainThreadOnly]
    #[name = "PlumariQuickPanel"]
    struct QuickPanel;

    impl QuickPanel {
        #[unsafe(method(canBecomeKeyWindow))]
        fn can_become_key_window(&self) -> bool {
            true
        }
        #[unsafe(method(canBecomeMainWindow))]
        fn can_become_main_window(&self) -> bool {
            false
        }
    }
);

/// Call once on the main thread, before the window is first shown.
pub fn make(window: &WebviewWindow) {
    let Ok(ptr) = window.ns_window() else { return };
    // SAFETY: ptr is the live NSWindow of this window, which exists as long as the app runs.
    unsafe {
        AnyObject::set_class(&*ptr.cast::<AnyObject>(), QuickPanel::class());
        let w = &*ptr.cast::<NSWindow>();
        w.setStyleMask(w.styleMask() | NSWindowStyleMask::NonactivatingPanel);
        w.setHidesOnDeactivate(false);
    }
}

pub fn show(window: &WebviewWindow) {
    let w = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Ok(ptr) = w.ns_window() else { return };
        // SAFETY: as above, and this runs on the main thread.
        let ns = unsafe { &*ptr.cast::<NSWindow>() };
        ns.orderFrontRegardless();
        ns.makeKeyWindow();
    });
}
