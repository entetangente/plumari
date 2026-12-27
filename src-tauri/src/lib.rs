//! The native half of plumari: windows, menu bar, global shortcut and saving files.
//! All tools run in the web view. Only update.rs (new versions) and ai.rs (the language model, after a click) talk to the network.

mod ai;
mod files;
mod idea;
mod model;
mod notify;
#[cfg(target_os = "macos")]
mod panel;
mod picture;
mod update;
mod windows;

use std::{
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};
use tauri::{
    menu::{MenuBuilder, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, WindowEvent, Wry,
};
#[cfg(target_os = "macos")]
use tauri::menu::{Menu, PredefinedMenuItem, SubmenuBuilder};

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
#[cfg(target_os = "macos")]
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
    let app = tauri::Builder::default();
    // Opening plumari again shows the one that is already running. macOS does this by itself.
    #[cfg(windows)]
    let app = app.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        let away = app.get_webview_window("main").is_some_and(|w| !w.is_visible().unwrap_or(true));
        windows::show_main(app);
        // For the person this is a start like any other, so the bird hatches again.
        if away {
            let _ = app.emit_to("main", "started-again", ());
        }
    }));
    app.plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(files::Saves::default())
        .manage(update::Busy::default())
        .manage(ai::Ai::default())
        .invoke_handler(tauri::generate_handler![
            files::save_begin,
            files::save_chunk,
            files::save_end,
            files::save_cancel,
            files::reveal,
            windows::hide_quick,
            windows::open_in_main,
            windows::set_shortcut,
            idea::open_idea,
            notify::notify_allowed,
            notify::notify,
            picture::copy_picture,
            update::update_find,
            update::update_install,
            update::update_forget,
            ai::ai_state,
            ai::ai_load,
            ai::ai_stop,
            ai::ai_remove,
            ai::ai_ask,
            set_labels,
            ready
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            // The test app is only ever built on this computer and never replaces itself.
            let test = app.config().identifier.ends_with(".test");
            if test {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.set_title("plumari Test");
                }
            } else {
                update::at_start(&handle);
            }
            notify::start(&handle);
            ai::start(&handle)?;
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
            let tray = TrayIconBuilder::with_id("bird");
            #[cfg(target_os = "macos")]
            let tray = tray
                .icon_templated(tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .title(if test { "Test" } else { "" });
            // Beside the clock on Windows: the bird in colour, one click opens plumari, the right button the menu.
            #[cfg(not(target_os = "macos"))]
            let tray = tray
                .icon(if test {
                    tauri::image::Image::from_bytes(include_bytes!("../icons/test/32x32.png"))?
                } else {
                    tauri::image::Image::from_bytes(include_bytes!("../icons/32x32.png"))?
                })
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::Click {
                        button: tauri::tray::MouseButton::Left,
                        button_state: tauri::tray::MouseButtonState::Up,
                        ..
                    } = event
                    {
                        windows::show_main(tray.app_handle());
                    }
                });
            tray
                .tooltip(if test { "plumari Test" } else { "plumari" })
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
            // plumari Test may have fetched or deleted the language model in the meantime.
            WindowEvent::Focused(true) if window.label() == "main" => {
                let _ = window.emit("ai", ());
            }
            WindowEvent::Focused(false) if window.label() == "quick" => windows::left_quick(window.app_handle()),
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("plumari could not start")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                ai::end(app);
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { has_visible_windows: false, .. } = event {
                windows::show_main(app);
            }
        });
}
