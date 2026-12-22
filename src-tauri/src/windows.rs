use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// What the quick window hands to the main window.
#[derive(Clone, Serialize, Deserialize)]
pub struct Handover {
    tool: String,
    mode: Option<String>,
    text: Option<String>,
    mime: Option<String>,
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
    if let (Some(m), Ok(size)) = (screen, w.outer_size()) {
        let x = m.position().x + (m.size().width as i32 - size.width as i32) / 2;
        let y = m.position().y + (m.size().height as f64 * 0.16) as i32;
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
    #[cfg(target_os = "macos")]
    crate::panel::show(&w);
    #[cfg(not(target_os = "macos"))]
    {
        let _ = w.show();
        let _ = w.set_focus();
    }
    let _ = app.emit_to("quick", "quick-shown", ());
}

fn toggle_quick(app: &AppHandle) {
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
