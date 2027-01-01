//! The native half of plumari: windows, menu bar, global shortcut and saving files.
//! All tools run in the web view. Only update.rs (new versions) and ai.rs (the language model, after a click) talk to the network.

mod ai;
#[cfg(target_os = "linux")]
mod entry;
#[cfg(target_os = "macos")]
mod finder;
mod files;
mod hand;
mod idea;
#[cfg(target_os = "linux")]
mod keys;
#[cfg(target_os = "linux")]
mod linux;
mod model;
mod notify;
mod opened;
#[cfg(target_os = "macos")]
mod panel;
mod picture;
mod system;
mod update;
mod windows;

use std::{
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, WindowEvent};
#[cfg(not(target_os = "linux"))]
use tauri::{
    menu::{MenuBuilder, MenuItem},
    tray::TrayIconBuilder,
    Wry,
};
#[cfg(not(target_os = "linux"))]
use plumari_tray as _;
#[cfg(target_os = "macos")]
use tauri::menu::{Menu, PredefinedMenuItem, SubmenuBuilder};

/// Built for the Microsoft Store, which signs, installs and updates plumari itself.
pub(crate) fn store(app: &AppHandle) -> bool {
    app.config().identifier.ends_with(".store")
}

#[cfg(not(target_os = "linux"))]
struct Labels {
    quick: MenuItem<Wry>,
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn set_labels(app: AppHandle, quick: String, open: String, quit: String) {
    linux::label_tray(&app, [quick, open, quit]);
}
#[cfg(not(target_os = "linux"))]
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

static SHOWN: AtomicBool = AtomicBool::new(false);
fn show_first(app: &AppHandle) {
    if !SHOWN.swap(true, Ordering::Relaxed) {
        // The shortcut of the system was pressed while plumari was not running.
        #[cfg(target_os = "linux")]
        if std::env::args().any(|a| a == "--quick") {
            return windows::show_quick(app);
        }
        windows::show_main(app);
    }
}

/// Files from the Explorer or the Finder. Says whether there were any.
fn arrive(app: &AppHandle, files: impl IntoIterator<Item = std::path::PathBuf>) -> bool {
    let some = app.state::<opened::Opened>().add(files);
    if some {
        // At the start itself the window comes by itself, once the page is painted.
        if SHOWN.load(Ordering::Relaxed) {
            windows::show_main(app);
        }
        let _ = app.emit_to("main", "opened", ());
    }
    some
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

/// The bird in the menu bar or beside the clock.
#[cfg(not(target_os = "linux"))]
fn tray(app: &tauri::App, test: bool) -> tauri::Result<()> {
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
    Ok(())
}

/// The rules in tauri.conf.json already keep every tool off the network. They do not cover one way out: a page
/// that simply goes to another address and takes something along. So the windows never leave plumari.
fn at_home(url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" | "blob" | "about" => true,
        "http" | "https" => url.host_str() == Some("tauri.localhost") || (tauri::is_dev() && url.host_str() == Some("127.0.0.1")),
        _ => false,
    }
}

pub fn run() {
    #[cfg(target_os = "linux")]
    {
        if linux::answered() {
            return;
        }
        linux::find_files();
        linux::prepare();
    }
    let app = tauri::Builder::default();
    // Opening plumari again shows the one that is already running. macOS does this by itself.
    #[cfg(not(target_os = "macos"))]
    let app = app.plugin(tauri_plugin_single_instance::init(|app, args, _folder| {
        // Wayland gives no program a shortcut of its own. There people set one in the system that runs this.
        #[cfg(target_os = "linux")]
        if args.iter().any(|a| a == "--quick") {
            return windows::toggle_quick(app);
        }
        #[cfg(target_os = "linux")]
        let args = args.iter().map(|a| linux::file(a, std::path::Path::new(&_folder)));
        // Several files marked in the Explorer come one by one, each from a start of its own.
        if arrive(app, args.into_iter().skip(1).map(Into::into)) {
            return;
        }
        let away = app.get_webview_window("main").is_some_and(|w| !w.is_visible().unwrap_or(true));
        windows::show_main(app);
        // For the person this is a start like any other, so the bird hatches again.
        if away {
            let _ = app.emit_to("main", "started-again", ());
        }
    }));
    app.plugin(tauri::plugin::Builder::<tauri::Wry>::new("home").on_navigation(|_, url| at_home(url)).build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(files::Saves::default())
        .manage(update::Busy::default())
        .manage(opened::Opened::default())
        .manage(ai::Ai::default())
        .invoke_handler(tauri::generate_handler![
            files::save_begin,
            files::save_chunk,
            files::save_end,
            files::save_cancel,
            files::reveal,
            opened::opened_take,
            opened::opened_read,
            opened::opened_done,
            hand::hand_dropped,
            hand::hand_pasted,
            hand::hand_picture,
            windows::hide_quick,
            windows::open_in_main,
            windows::set_shortcut,
            idea::open_idea,
            idea::open_imprint,
            idea::open_source,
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
            system::system_state,
            system::system_keys,
            system::system_menu,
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
            } else if !store(&handle) {
                update::at_start(&handle);
            }
            #[cfg(not(target_os = "linux"))]
            app.state::<opened::Opened>().add(std::env::args_os().skip(1).map(Into::into));
            #[cfg(target_os = "linux")]
            {
                let folder = std::env::current_dir().unwrap_or_default();
                app.state::<opened::Opened>().add(std::env::args().skip(1).map(|a| linux::file(&a, &folder)));
                linux::follow_look();
                linux::follow_zoom(&handle);
                if let Some(e) = entry::Entry::of(&handle) {
                    std::thread::spawn(move || e.keep_up());
                }
            }
            notify::start(&handle);
            ai::start(&handle)?;
            #[cfg(target_os = "macos")]
            app.set_menu(app_menu(&handle)?)?;
            #[cfg(target_os = "macos")]
            finder::start(&handle);
            #[cfg(target_os = "macos")]
            if let Some(w) = app.get_webview_window("quick") {
                panel::make(&w);
            }

            #[cfg(target_os = "linux")]
            linux::tray(&handle, test);
            #[cfg(target_os = "linux")]
            for w in app.webview_windows().values() {
                hand::watch(w);
            }
            #[cfg(not(target_os = "linux"))]
            tray(app, test)?;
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
                // Without a tray nothing would show that plumari is still there, and nothing could end it.
                #[cfg(target_os = "linux")]
                if window.label() == "main" && !linux::has_tray() {
                    return window.app_handle().exit(0);
                }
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
            // "Open with" in the Finder.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = &event {
                arrive(app, urls.iter().filter_map(|u| u.to_file_path().ok()));
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { has_visible_windows: false, .. } = event {
                windows::show_main(app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::at_home;

    #[test]
    fn windows_stay_in_plumari() {
        let is = |u: &str| at_home(&u.parse().unwrap());
        for u in ["tauri://localhost/de/pdf", "http://tauri.localhost/quick.html", "blob:tauri://localhost/1", "about:blank"] {
            assert!(is(u), "{u}");
        }
        for u in ["https://example.com/?text=secret", "http://tauri.localhost.example.com/", "http://192.168.0.1/", "file:///etc/passwd", "data:text/html,x", "mailto:a@example.com"] {
            assert!(!is(u), "{u}");
        }
    }
}
