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
        #[cfg(target_os = "linux")]
        crate::linux::focus(&w);
        #[cfg(not(target_os = "linux"))]
        let _ = w.set_focus();
    }
}

/// On the screen with the pointer, in the upper third, where the eyes already are.
pub fn show_quick(app: &AppHandle) {
    // The keys and a second start of plumari report on threads of their own, and GTK listens only to the main one.
    #[cfg(target_os = "linux")]
    {
        let a = app.clone();
        let _ = app.run_on_main_thread(move || place_quick(&a));
    }
    #[cfg(not(target_os = "linux"))]
    place_quick(app);
}

fn place_quick(app: &AppHandle) {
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
        let z = crate::linux::zoom();
        let size = tauri::LogicalSize::new(c.width * z, c.height * z);
        // GTK gives a fixed window the size its content asks for. Two equal limits hold it at this one.
        let _ = w.set_resizable(true);
        let _ = w.set_min_size(Some(size));
        let _ = w.set_max_size(Some(size));
        let _ = w.set_size(size);
        size.to_physical::<u32>(screen.as_ref().map_or(1.0, |m| m.scale_factor()))
    });
    if let (Some(m), Some(size)) = (screen, size) {
        let x = m.position().x + (m.size().width as i32 - size.width as i32) / 2;
        let y = m.position().y + ((m.size().height as f64 * 0.16) as i32).min((m.size().height as i32 - size.height as i32).max(0));
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
    focus_quick(&w);
    #[cfg(target_os = "linux")]
    let opaque = crate::linux::opaque();
    #[cfg(not(target_os = "linux"))]
    let opaque = false;
    let _ = app.emit_to("quick", "quick-shown", opaque);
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
fn on_main(app: &AppHandle, ask: fn() -> bool) -> bool {
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = app.run_on_main_thread(move || {
        let _ = tx.send(ask());
    });
    rx.recv().unwrap_or(false)
}
#[cfg(target_os = "linux")]
fn button_down_from(app: &AppHandle) -> bool {
    on_main(app, crate::linux::button_down)
}
/// Under Wayland the button is not known, only a drag that has begun. So the quick window stays a moment longer.
#[cfg(target_os = "linux")]
fn left_under_wayland(app: &AppHandle, w: WebviewWindow) {
    let app = app.clone();
    std::thread::spawn(move || {
        let back = || !w.is_visible().unwrap_or(false) || w.is_focused().unwrap_or(false);
        let wait = || std::thread::sleep(Duration::from_millis(30));
        crate::hand::dropped_on_quick();
        let start = std::time::Instant::now();
        while !on_main(&app, crate::linux::dragging) {
            if back() {
                return;
            }
            if start.elapsed() > Duration::from_millis(500) {
                let _ = w.hide();
                return;
            }
            wait();
        }
        while on_main(&app, crate::linux::dragging) && !back() {
            wait();
        }
        std::thread::sleep(Duration::from_millis(100));
        if back() {
            return;
        }
        if crate::hand::dropped_on_quick() {
            focus_quick(&w);
        } else {
            let _ = w.hide();
        }
    });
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
    #[cfg(target_os = "linux")]
    if crate::keys::wayland() {
        return left_under_wayland(app, w);
    }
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
        #[cfg(target_os = "linux")]
        crate::linux::focus(w);
        #[cfg(not(target_os = "linux"))]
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

/// What the system shows beside the keys, in its own settings.
#[cfg(target_os = "linux")]
pub fn quick_words() -> String {
    let german = gtk::glib::language_names().first().is_some_and(|l| l.starts_with("de"));
    if german { "Schnellsuche" } else { "Quick search" }.into()
}

/// Replaces the global shortcut. Fails when the keys are unknown or taken by another program.
#[tauri::command]
pub fn set_shortcut(app: AppHandle, keys: String) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    if crate::keys::wayland() {
        let _: Shortcut = keys.parse().map_err(|e| format!("{e}"))?;
        // Without such a service, listening like any older program is better than nothing.
        let (a, k) = (app.clone(), keys.clone());
        if crate::keys::start(&app, &keys, quick_words(), move || drop(listen(&a, &k))) || crate::keys::keys().is_some() {
            return Ok(());
        }
    }
    listen(&app, &keys)
}

fn listen(app: &AppHandle, keys: &str) -> Result<(), String> {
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
