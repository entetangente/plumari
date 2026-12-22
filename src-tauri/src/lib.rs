//! The native half of plumari: windows, menu bar, global shortcut and saving files.
//! All tools run in the web view. Nothing here talks to the network.

mod files;
#[cfg(target_os = "macos")]
mod panel;
mod windows;

use std::{
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};
use tauri::{
    menu::{Menu, MenuBuilder, MenuItem, PredefinedMenuItem, SubmenuBuilder},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, RunEvent, WindowEvent, Wry,
};

struct Labels {
    quick: MenuItem<Wry>,
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

#[tauri::command]
fn set_labels(labels: tauri::State<Labels>, quick: String, open: String, quit: String) {
    let _ = labels.quick.set_text(quick);
    let _ = labels.open.set_text(open);
    let _ = labels.quit.set_text(quit);
}

/// The first picture is painted, so the window can appear without a white flash.
#[tauri::command]
fn ready(app: AppHandle) {
    show_first(&app);
}

fn show_first(app: &AppHandle) {
    static SHOWN: AtomicBool = AtomicBool::new(false);
    if !SHOWN.swap(true, Ordering::Relaxed) {
        windows::show_main(app);
    }
}

/// The menu at the top of the screen. macOS needs it for copy, paste and the like.
fn app_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let settings = MenuItem::with_id(app, "settings", "Einstellungen …", true, Some("CmdOrCtrl+,"))?;
    let quick = MenuItem::with_id(app, "quick", "Schnellsuche", true, None::<&str>)?;
    let first = SubmenuBuilder::new(app, "plumari")
        .item(&settings)
        .item(&quick)
        .separator()
        .item(&PredefinedMenuItem::hide(app, Some("plumari ausblenden"))?)
        .item(&PredefinedMenuItem::hide_others(app, Some("Andere ausblenden"))?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, Some("plumari beenden"))?)
        .build()?;
    let edit = SubmenuBuilder::new(app, "Bearbeiten")
        .item(&PredefinedMenuItem::undo(app, Some("Rückgängig"))?)
        .item(&PredefinedMenuItem::redo(app, Some("Wiederholen"))?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, Some("Ausschneiden"))?)
        .item(&PredefinedMenuItem::copy(app, Some("Kopieren"))?)
        .item(&PredefinedMenuItem::paste(app, Some("Einfügen"))?)
        .item(&PredefinedMenuItem::select_all(app, Some("Alles auswählen"))?)
        .build()?;
    let window = SubmenuBuilder::new(app, "Fenster")
        .item(&PredefinedMenuItem::minimize(app, Some("Im Dock ablegen"))?)
        .item(&PredefinedMenuItem::fullscreen(app, Some("Vollbild"))?)
        .item(&PredefinedMenuItem::close_window(app, Some("Fenster schließen"))?)
        .build()?;
    MenuBuilder::new(app).items(&[&first, &edit, &window]).build()
}

fn on_menu(app: &AppHandle, id: &str) {
    match id {
        "quick" => windows::show_quick(app),
        "open" => windows::show_main(app),
        "settings" => {
            windows::show_main(app);
            let _ = app.emit_to("main", "go", "settings");
        }
        "quit" => app.exit(0),
        _ => {}
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(files::Saves::default())
        .invoke_handler(tauri::generate_handler![
            files::save_begin,
            files::save_chunk,
            files::save_end,
            files::save_cancel,
            files::reveal,
            windows::hide_quick,
            windows::open_in_main,
            windows::set_shortcut,
            set_labels,
            ready
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(target_os = "macos")]
            app.set_menu(app_menu(&handle)?)?;
            #[cfg(target_os = "macos")]
            if let Some(w) = app.get_webview_window("quick") {
                panel::make(&w);
            }

            let quick = MenuItem::with_id(app, "quick", "Schnellsuche", true, None::<&str>)?;
            let open = MenuItem::with_id(app, "open", "plumari öffnen", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "plumari beenden", true, None::<&str>)?;
            let menu = MenuBuilder::new(app).items(&[&quick, &open]).separator().item(&quit).build()?;
            app.manage(Labels { quick, open, quit });
            TrayIconBuilder::with_id("bird")
                .icon_templated(tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .tooltip("plumari")
                .menu(&menu)
                .build(app)?;
            // Should the page ever fail to report, the window still opens.
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(4));
                show_first(&handle);
            });
            Ok(())
        })
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()))
        .on_window_event(|window, event| match event {
            // Closing puts plumari away. It stays in the menu bar, ready for the shortcut.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            WindowEvent::Focused(false) if window.label() == "quick" => {
                let _ = window.hide();
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("plumari could not start")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { has_visible_windows: false, .. } = event {
                windows::show_main(app);
            }
        });
}
