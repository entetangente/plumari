use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// What the quick window hands to the main window.
#[derive(Clone, Serialize, Deserialize)]
pub struct Handover {
    tool: String,
    mode: Option<String>,
    text: Option<String>,
    mime: Option<String>,
    parcel: Option<String>,
}

pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// On the screen with the pointer, in the upper third, where the eyes already are.
pub fn show_quick(app: &AppHandle) {
    let Some(w) = app.get_webview_window("quick") else { return };
    let screen = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| w.primary_monitor().ok().flatten());
    #[cfg(not(target_os = "linux"))]
    let size = w.outer_size().ok();
    // GTK does not know the size of a window that was never on the screen, but it never changes.
    #[cfg(target_os = "linux")]
    let size = app.config().app.windows.iter().find(|c| c.label == "quick").map(|c| {
        tauri::LogicalSize::new(c.width, c.height).to_physical::<u32>(screen.as_ref().map_or(1.0, |m| m.scale_factor()))
    });
    if let (Some(m), Some(size)) = (screen, size) {
        let x = m.position().x + (m.size().width as i32 - size.width as i32) / 2;
        let y = m.position().y + (m.size().height as f64 * 0.16) as i32;
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
    focus_quick(&w);
    let _ = app.emit_to("quick", "quick-shown", ());
}

/// Is a mouse button down right now, in whatever program?
#[cfg(target_os = "macos")]
fn button_down() -> bool {
    objc2_app_kit::NSEvent::pressedMouseButtons() != 0
}
#[cfg(windows)]
fn button_down() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
    // SAFETY: only asks for the state of a key.
    [VK_LBUTTON, VK_RBUTTON].iter().any(|k| unsafe { GetAsyncKeyState(*k as i32) } < 0)
}

/// Only the main thread may ask on Linux, so the answer comes from there.
#[cfg(target_os = "linux")]
fn button_down_from(app: &AppHandle) -> bool {
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = app.run_on_main_thread(move || {
        let _ = tx.send(crate::linux::button_down());
    });
    rx.recv().unwrap_or(false)
}
#[cfg(not(target_os = "linux"))]
fn button_down_from(_app: &AppHandle) -> bool {
    button_down()
}

fn pointer_in(app: &AppHandle, w: &WebviewWindow) -> bool {
    let (Ok(p), Ok(at), Ok(size)) = (app.cursor_position(), w.outer_position(), w.outer_size()) else { return false };
    let (x, y) = (p.x - at.x as f64, p.y - at.y as f64);
    x >= 0.0 && y >= 0.0 && x < size.width as f64 && y < size.height as f64
}

/// Another program took the keyboard. The quick window goes away, but a click elsewhere can also be the
/// beginning of a file being dragged here, so it waits for the button to be let go.
pub fn left_quick(app: &AppHandle) {
    let Some(w) = app.get_webview_window("quick") else { return };
    if !button_down_from(app) {
        let _ = w.hide();
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        while button_down_from(&app) {
            std::thread::sleep(Duration::from_millis(30));
        }
        if !w.is_visible().unwrap_or(false) || w.is_focused().unwrap_or(false) {
            return;
        }
        if pointer_in(&app, &w) {
            // The file was dropped here: take the keyboard back, so Enter works.
            focus_quick(&w);
        } else {
            let _ = w.hide();
        }
    });
}

fn focus_quick(w: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    crate::panel::show(w);
    #[cfg(not(target_os = "macos"))]
    {
        let _ = w.show();
        let _ = w.set_focus();
    }
}

pub fn toggle_quick(app: &AppHandle) {
    match app.get_webview_window("quick") {
        Some(w) if w.is_visible().unwrap_or(false) => {
            let _ = w.hide();
        }
        _ => show_quick(app),
    }
}

#[tauri::command]
pub fn hide_quick(app: AppHandle) {
    if let Some(w) = app.get_webview_window("quick") {
        let _ = w.hide();
    }
}

#[tauri::command]
pub fn open_in_main(app: AppHandle, payload: Handover) {
    hide_quick(app.clone());
    show_main(&app);
    let _ = app.emit_to("main", "handover", payload);
}

/// Replaces the global shortcut. Fails when the keys are unknown or taken by another program.
#[tauri::command]
pub fn set_shortcut(app: AppHandle, keys: String) -> Result<(), String> {
    let shortcut: Shortcut = keys.parse().map_err(|e| format!("{e}"))?;
    let all = app.global_shortcut();
    all.unregister_all().map_err(|e| e.to_string())?;
    all.on_shortcut(shortcut, |app, _, event| {
        if event.state() == ShortcutState::Pressed {
            toggle_quick(app);
        }
    })
    .map_err(|e| e.to_string())
}
