//! Files dropped on plumari or pasted into it, for Linux. The web view there gives them to no page at all
//! (webkit.org/b/271957), so they come from the system directly. See src/hand.ts for the other half.

use crate::opened::{Item, Opened};
use tauri::{ipc::Response, AppHandle, State, WebviewWindow};

/// The files that were let go over this window a moment ago. Before that, the page learns nothing about them.
#[tauri::command(async)]
pub fn hand_dropped(window: WebviewWindow, opened: State<Opened>) -> Vec<Item> {
    #[cfg(target_os = "linux")]
    return opened.hand(linux::take(window.label()));
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (window, opened);
        Vec::new()
    }
}

/// The files on the clipboard. The page asks only when someone pastes.
#[tauri::command(async)]
pub fn hand_pasted(app: AppHandle, opened: State<Opened>) -> Vec<Item> {
    #[cfg(target_os = "linux")]
    return opened.hand(linux::copied(&app));
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (app, opened);
        Vec::new()
    }
}

/// The picture on the clipboard as PNG, a screenshot for example. Empty when there is none.
#[tauri::command(async)]
pub fn hand_picture(app: AppHandle) -> Response {
    #[cfg(target_os = "linux")]
    return Response::new(linux::picture(&app));
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        Response::new(Vec::<u8>::new())
    }
}

#[cfg(target_os = "linux")]
pub use linux::{dropped_on_quick, watch};

#[cfg(target_os = "linux")]
mod linux {
    use gtk::{gdk, gio, glib::GString, prelude::*};
    use std::{
        collections::HashMap,
        path::PathBuf,
        sync::{atomic::{AtomicBool, Ordering}, mpsc::{channel, Sender}, LazyLock, Mutex},
        time::Duration,
    };
    use tauri::{AppHandle, Emitter, WebviewWindow};

    #[derive(Default)]
    struct Held {
        files: Vec<PathBuf>,
        let_go: bool,
    }
    static HELD: LazyLock<Mutex<HashMap<String, Held>>> = LazyLock::new(Mutex::default);
    static ON_QUICK: AtomicBool = AtomicBool::new(false);

    fn local(uris: &[GString]) -> Vec<PathBuf> {
        uris.iter().filter_map(|u| gio::File::for_uri(u).path()).filter(|p| p.is_file()).collect()
    }

    /// The web view asks for the names as soon as something is dragged over it. This only listens in.
    pub fn watch(w: &WebviewWindow) {
        let win = w.clone();
        let _ = w.with_webview(move |v| {
            let (view, w) = (v.inner(), win.clone());
            view.connect_drag_data_received(move |_, _, _, _, data, _, _| {
                if data.target().name() != "text/uri-list" {
                    return;
                }
                let files = local(&data.uris());
                let _ = w.emit_to(w.label(), "hand", !files.is_empty());
                HELD.lock().unwrap().insert(w.label().into(), Held { files, let_go: false });
            });
            view.connect_drag_drop(move |_, _, _, _, _| {
                if let Some(h) = HELD.lock().unwrap().get_mut(win.label()) {
                    h.let_go = true;
                }
                if win.label() == "quick" {
                    ON_QUICK.store(true, Ordering::Relaxed);
                }
                false
            });
        });
    }
    /// Was something dropped on the quick window since the last time this was asked?
    pub fn dropped_on_quick() -> bool {
        ON_QUICK.swap(false, Ordering::Relaxed)
    }
    pub fn take(label: &str) -> Vec<PathBuf> {
        let mut held = HELD.lock().unwrap();
        if held.get(label).is_some_and(|h| h.let_go) { held.remove(label).unwrap_or_default().files } else { Vec::new() }
    }

    /// Asks the clipboard on the main thread and waits here. Another program has to answer, and may be stuck.
    fn ask<T: Send + Default + 'static>(app: &AppHandle, f: impl FnOnce(gtk::Clipboard, Sender<T>) + Send + 'static) -> T {
        let (tx, rx) = channel();
        let _ = app.run_on_main_thread(move || f(gtk::Clipboard::get(&gdk::SELECTION_CLIPBOARD), tx));
        rx.recv_timeout(Duration::from_secs(5)).unwrap_or_default()
    }
    pub fn copied(app: &AppHandle) -> Vec<PathBuf> {
        ask(app, |board, tx| {
            board.request_uris(move |_, uris| {
                let _ = tx.send(local(uris));
            })
        })
    }
    pub fn picture(app: &AppHandle) -> Vec<u8> {
        ask(app, |board, tx| {
            board.request_contents(&gdk::Atom::intern("image/png"), move |board, data| {
                let png = data.data();
                if !png.is_empty() {
                    let _ = tx.send(png);
                    return;
                }
                // In another format. GTK reads it, and the page gets a PNG all the same.
                board.request_image(move |_, p| {
                    let _ = tx.send(p.and_then(|p| p.save_to_bufferv("png", &[]).ok()).map(|b| b.to_vec()).unwrap_or_default());
                });
            })
        })
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn nothing_is_told_before_it_is_let_go() {
            let held = |let_go| HELD.lock().unwrap().insert("t".into(), Held { files: vec!["/a".into()], let_go });
            held(false);
            assert!(take("t").is_empty());
            held(true);
            assert_eq!(take("t"), [PathBuf::from("/a")]);
            assert!(take("t").is_empty(), "nothing arrives twice");
        }

        #[test]
        fn names_from_the_system() {
            let file = std::env::temp_dir().join(format!("plumari Ä 100% {}.txt", std::process::id()));
            std::fs::write(&file, "x").unwrap();
            let uri = gio::File::for_path(&file).uri();
            assert!(uri.contains("%20"));
            assert_eq!(local(&[uri, "https://plumari.app/a.txt".into(), "file:///".into()]), [file.clone()]);
            std::fs::remove_file(file).unwrap();
        }
    }
}
