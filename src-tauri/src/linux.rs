//! What is different on Linux: desktops without a tray, X11 and Wayland, and running from an AppImage.

use gtk::{gio, glib, prelude::*};
use std::{
    env,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager};

const HELP: &str = "\
plumari, small tools on your own device

  plumari [FILE ...]   open plumari, with these files
  plumari --quick      open the quick search, also as a shortcut of your system
  plumari --version
  plumari --help

https://github.com/entetangente/plumari";

/// Words from a terminal that only want an answer. Says whether there were any.
pub fn answered() -> bool {
    let text = match env::args().nth(1).as_deref() {
        Some("--version" | "-V") => concat!("plumari ", env!("CARGO_PKG_VERSION")),
        Some("--help" | "-h") => HELP,
        _ => return false,
    };
    println!("{text}");
    true
}

/// A terminal names files as seen from its folder, some file managers as an address.
pub fn file(word: &str, folder: &Path) -> PathBuf {
    if word.starts_with("file:") {
        return glib::filename_from_uri(word).map(|x| x.0).unwrap_or_default();
    }
    if word.starts_with('-') { PathBuf::new() } else { folder.join(word) }
}

/// An AppImage starts its program in a folder of its own. So files named as seen from the folder of the person
/// get their whole path first, and plumari starts once more with these.
pub fn find_files() {
    let Some(folder) = env::var_os("APPIMAGE").and_then(|_| env::var_os("OWD").or_else(|| env::var_os("PWD"))) else { return };
    let words: Vec<String> = env::args().skip(1).collect();
    let whole = named(&words, Path::new(&folder));
    if whole != words {
        if let Ok(me) = env::current_exe() {
            use std::os::unix::process::CommandExt;
            // Comes back only when that fails.
            let _ = std::process::Command::new(me).args(whole).exec();
        }
    }
}
fn named(words: &[String], folder: &Path) -> Vec<String> {
    words.iter().map(|w| {
        if w.is_empty() || w.starts_with(['-', '/']) || w.starts_with("file:") { return w.clone() }
        folder.join(w).to_str().filter(|x| x.starts_with('/')).map_or(w.clone(), Into::into)
    }).collect()
}

/// Before anything else runs, because other threads must not read the environment meanwhile.
pub fn prepare() {
    let unset = |k: &str| env::var_os(k).is_none();
    // Under Wayland a program may neither place its window nor keep it above others, and the quick window
    // needs both. Through XWayland, which every large desktop brings along, it can.
    if unset("GDK_BACKEND") && !unset("DISPLAY") {
        env::set_var("GDK_BACKEND", "x11");
    }
    // The window of KDE for choosing files instead of the one of GTK.
    if unset("GTK_USE_PORTAL") && env::var("XDG_CURRENT_DESKTOP").is_ok_and(|d| d.split(':').any(|d| d == "KDE")) {
        env::set_var("GTK_USE_PORTAL", "1");
    }
    // With the driver of NVIDIA the window often stays empty otherwise.
    if unset("WEBKIT_DISABLE_DMABUF_RENDERER") && (Path::new("/proc/driver/nvidia").exists() || bare()) {
        env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
}

/// For starting other programs. An AppImage points to its own libraries, which would break them.
pub fn outside(c: &mut Command) -> &mut Command {
    let Some(dir) = env::var_os("APPDIR") else { return c };
    for (k, v) in env::vars_os() {
        let Some(name) = k.to_str() else { continue };
        if name == "LD_LIBRARY_PATH" || name == "GDK_BACKEND" || ["GTK_", "GST_", "GIO_", "GDK_PIXBUF", "GSETTINGS_", "WEBKIT_", "PYTHON", "PERL", "QT_PLUGIN"].iter().any(|p| name.starts_with(p)) {
            c.env_remove(name);
        } else if name == "PATH" || name == "XDG_DATA_DIRS" {
            if let Ok(rest) = env::join_paths(env::split_paths(&v).filter(|p| !p.starts_with(&dir))) {
                c.env(name, rest);
            }
        }
    }
    c
}

/// The program of the language model needs OpenSSL 3 and libgomp, which not every system has. The AppImage
/// brings both. Call it after outside().
pub fn lend(c: &mut Command) -> &mut Command {
    if let Some(dir) = env::var_os("APPDIR") {
        c.env("LD_LIBRARY_PATH", Path::new(&dir).join("usr/lib"));
    }
    c
}

fn call(bus: &gio::DBusConnection, to: [&str; 4], with: &glib::Variant) -> Result<glib::Variant, String> {
    bus.call_sync(Some(to[0]), to[1], to[2], to[3], Some(with), None, gio::DBusCallFlags::NONE, 3000, gio::Cancellable::NONE).map_err(|e| e.to_string())
}
fn bus() -> Result<gio::DBusConnection, String> {
    gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE).map_err(|e| e.to_string())
}

/// GNOME shows no icons of programs unless an extension adds them, as Ubuntu does.
pub fn has_tray() -> bool {
    bus()
        .and_then(|b| call(&b, ["org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "NameHasOwner"], &("org.kde.StatusNotifierWatcher",).to_variant()))
        .is_ok_and(|v| v.get::<(bool,)>() == Some((true,)))
}

/// Dark or light as the system says. GTK 3 itself only knows the older way through the name of the theme.
pub fn follow_look() {
    fn apply(v: &glib::Variant) {
        let mut v = v.clone();
        while let Some(inner) = v.is_type(glib::VariantTy::VARIANT).then(|| v.as_variant()).flatten() {
            v = inner;
        }
        // 1 is dark, 2 is light, 0 leaves it to the theme.
        if let (Some(how @ 1..), Some(s)) = (v.get::<u32>(), gtk::Settings::default()) {
            s.set_gtk_application_prefer_dark_theme(how == 1);
        }
    }
    const LOOK: (&str, &str) = ("org.freedesktop.appearance", "color-scheme");
    const TO: [&str; 3] = ["org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop", "org.freedesktop.portal.Settings"];
    let Ok(b) = bus() else { return };
    #[allow(deprecated)]
    b.signal_subscribe(Some(TO[0]), Some(TO[2]), Some("SettingChanged"), Some(TO[1]), Some(LOOK.0), gio::DBusSignalFlags::NONE, |_, _, _, _, _, v| {
        if v.child_value(1).str() == Some(LOOK.1) {
            apply(&v.child_value(2));
        }
    });
    b.call(Some(TO[0]), TO[1], TO[2], "Read", Some(&LOOK.to_variant()), None, gio::DBusCallFlags::NONE, 5000, gio::Cancellable::NONE, |r| {
        if let Ok(v) = r {
            apply(&v.child_value(0));
        }
    });
}

/// How much larger than usual the system wants everything. Many desktops scale programs only through the size
/// of the text, and the web view pays no attention to that. Whole steps of the screen come on top, by GTK.
pub fn zoom() -> f64 {
    let dpi = gtk::Settings::default().map_or(-1, |s| s.gtk_xft_dpi());
    if dpi <= 0 { 1.0 } else { (dpi as f64 / 1024.0 / 96.0).clamp(1.0, 3.0) }
}
/// Gives both windows that size, now and whenever it changes. Call it on the main thread.
pub fn follow_zoom(app: &AppHandle) {
    let apply = |app: &AppHandle| {
        let z = zoom();
        for c in &app.config().app.windows {
            let Some(w) = app.get_webview_window(&c.label) else { continue };
            let _ = w.set_zoom(z);
            if c.label != "main" {
                continue;
            }
            // Never larger than the screen, as on small laptops.
            let room = w.current_monitor().ok().flatten().or_else(|| w.primary_monitor().ok().flatten()).or_else(|| w.available_monitors().ok()?.into_iter().next()).map(|m| m.work_area().size.to_logical::<f64>(m.scale_factor()));
            let fit = |x: f64, y: f64| {
                let r = room.unwrap_or(tauri::LogicalSize::new(x * z, y * z));
                tauri::LogicalSize::new((x * z).min(r.width), (y * z).min(r.height))
            };
            let _ = w.set_min_size(c.min_width.zip(c.min_height).map(|(x, y)| fit(x, y)));
            if !w.is_visible().unwrap_or(false) {
                let _ = w.set_size(fit(c.width, c.height));
            }
        }
    };
    apply(app);
    let app = app.clone();
    if let Some(s) = gtk::Settings::default() {
        s.connect_gtk_xft_dpi_notify(move |_| apply(&app));
    }
}

/// Is there nothing that puts the windows together, as with i3 or Openbox? The fast way of the web view then
/// leaves blank what another window had covered. Asked before GTK starts.
fn bare() -> bool {
    use x11::xlib;
    if crate::keys::wayland() {
        return false;
    }
    unsafe {
        let d = xlib::XOpenDisplay(std::ptr::null());
        if d.is_null() {
            return false;
        }
        let name = std::ffi::CString::new(format!("_NET_WM_CM_S{}", xlib::XDefaultScreen(d))).unwrap_or_default();
        let none = xlib::XGetSelectionOwner(d, xlib::XInternAtom(d, name.as_ptr(), 0)) == 0;
        xlib::XCloseDisplay(d);
        none
    }
}

/// Simple window managers cannot show what lies behind a window, and paint it black instead.
pub fn opaque() -> bool {
    gtk::gdk::Screen::default().is_some_and(|s| !s.is_composited())
}

static ALLOWED: Mutex<Option<String>> = Mutex::new(None);
/// The system allows the next window to take the keyboard.
pub fn allowed(token: Option<String>) {
    *ALLOWED.lock().unwrap() = token;
}
/// Brings a window to the front. Without a fresh time, GNOME only says that plumari "is ready".
pub fn focus(w: &tauri::WebviewWindow) {
    let w = w.clone();
    let _ = w.clone().run_on_main_thread(move || {
        let Ok(win) = w.gtk_window() else { return };
        if let Some(token) = ALLOWED.lock().unwrap().take() {
            win.set_startup_id(&token);
        }
        match win.window().and_then(|x| x.downcast::<gdkx11::X11Window>().ok()) {
            // SAFETY: a window that exists, on the main thread.
            Some(x) => win.present_with_time(unsafe { gdkx11::ffi::gdk_x11_get_server_time(x.as_ptr()) }),
            None => win.present(),
        }
    });
}

/// Shows the file marked in its folder. Every larger file manager answers to this name.
pub fn reveal(path: &Path) -> Result<(), String> {
    const FILES: [&str; 4] = ["org.freedesktop.FileManager1", "/org/freedesktop/FileManager1", "org.freedesktop.FileManager1", "ShowItems"];
    let marked = glib::filename_to_uri(path, None).map_err(|e| e.to_string()).and_then(|uri| call(&bus()?, FILES, &([uri.as_str()].as_slice(), "").to_variant()));
    if marked.is_ok() {
        return Ok(());
    }
    outside(&mut Command::new("xdg-open")).arg(path.parent().unwrap_or(path)).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// The name the desktops know plumari by, of its entry in the program menu and of its picture. It is not the
/// name of its data: that one ends in ".desktop", and KDE takes such a name for a file and drops the shortcut.
pub fn id(app: &AppHandle) -> &'static str {
    if app.config().identifier.ends_with(".test") { "app.plumari.plumari.test" } else { "app.plumari.plumari" }
}

/// The bird in the bar of the system. One click opens plumari, the right button the menu.
struct Bird {
    app: AppHandle,
    name: &'static str,
    icon: ksni::Icon,
    labels: [String; 3],
}
impl ksni::Tray for Bird {
    fn id(&self) -> String {
        id(&self.app).into()
    }
    fn title(&self) -> String {
        self.name.into()
    }
    fn icon_pixmap(&self) -> Vec<ksni::Icon> {
        vec![self.icon.clone()]
    }
    fn tool_tip(&self) -> ksni::ToolTip {
        ksni::ToolTip { title: self.name.into(), ..Default::default() }
    }
    fn activate(&mut self, _x: i32, _y: i32, token: Option<String>) {
        allowed(token);
        on_main(&self.app, "open");
    }
    fn menu(&self) -> Vec<ksni::MenuItem<Self>> {
        let item = |i: usize, id: &'static str| {
            ksni::menu::StandardItem { label: self.labels[i].clone(), activate: Box::new(move |b: &mut Self, _| on_main(&b.app, id)), ..Default::default() }.into()
        };
        vec![item(0, "quick"), item(1, "open"), ksni::MenuItem::Separator, item(2, "quit")]
    }
}
fn on_main(app: &AppHandle, id: &'static str) {
    let a = app.clone();
    let _ = app.run_on_main_thread(move || crate::on_menu(&a, id));
}

type Tray = ksni::blocking::Handle<Bird>;

pub fn tray(app: &AppHandle, test: bool) {
    use ksni::blocking::TrayMethods;
    let png: &[u8] = if test { include_bytes!("../icons/test/128x128.png") } else { include_bytes!("../icons/128x128.png") };
    let Ok(picture) = tauri::image::Image::from_bytes(png) else { return };
    // Red, green, blue, clear becomes clear, red, green, blue.
    let data = picture.rgba().chunks_exact(4).flat_map(|p| [p[3], p[0], p[1], p[2]]).collect();
    let bird = Bird {
        app: app.clone(),
        name: if test { "plumari Test" } else { "plumari" },
        icon: ksni::Icon { width: picture.width() as i32, height: picture.height() as i32, data },
        labels: ["Schnellsuche", "plumari öffnen", "plumari beenden"].map(String::from),
    };
    // The bar of the system may come later than plumari. Without any, there is just no bird.
    if let Ok(handle) = bird.assume_sni_available(true).spawn() {
        app.manage::<Tray>(handle);
    }
}
pub fn label_tray(app: &AppHandle, labels: [String; 3]) {
    if let Some(tray) = app.try_state::<Tray>() {
        tray.update(|b| b.labels = labels);
    }
}

const NOTES: [&str; 3] = ["org.freedesktop.Notifications", "/org/freedesktop/Notifications", "org.freedesktop.Notifications"];
static LAST: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

/// Calls back when a message of plumari was clicked. Call it on the main thread.
pub fn on_note(clicked: impl Fn() + Send + Sync + 'static) {
    let Ok(b) = bus() else { return };
    #[allow(deprecated)]
    b.signal_subscribe(Some(NOTES[0]), Some(NOTES[2]), Some("ActionInvoked"), Some(NOTES[1]), None, gio::DBusSignalFlags::NONE, move |_, _, _, _, _, v| {
        // Clicks on the messages of other programs arrive here too.
        if v.get::<(u32, String)>().is_some_and(|(id, _)| id == LAST.load(Ordering::Relaxed)) {
            clicked();
        }
    });
}
/// The icon is found by the name of the program, under which the package installed it.
pub fn note(title: &str, body: &str) -> Result<(), String> {
    let program = env::current_exe().ok().and_then(|p| Some(p.file_name()?.to_string_lossy().into_owned())).unwrap_or_default();
    let hints = glib::VariantDict::new(None);
    hints.insert("desktop-entry", &program);
    // Some desktops read the text as markup.
    let body = glib::markup_escape_text(body);
    let with = glib::Variant::tuple_from_iter([
        "plumari".to_variant(),
        // Replaces the message before, as on the other systems.
        LAST.load(Ordering::Relaxed).to_variant(),
        program.to_variant(),
        title.to_variant(),
        body.as_str().to_variant(),
        ["default", "plumari"].as_slice().to_variant(),
        hints.end(),
        (-1i32).to_variant(),
    ]);
    let v = call(&bus()?, [NOTES[0], NOTES[1], NOTES[2], "Notify"], &with)?;
    LAST.store(v.get::<(u32,)>().map_or(0, |v| v.0), Ordering::Relaxed);
    Ok(())
}

/// Is a mouse button down right now? Call it on the main thread.
pub fn button_down() -> bool {
    use gtk::gdk;
    (|| {
        let pointer = gdk::Display::default()?.default_seat()?.pointer()?;
        let (_, _, _, held) = gdk::Screen::default()?.root_window()?.device_position(&pointer);
        Some(held.intersects(gdk::ModifierType::BUTTON1_MASK | gdk::ModifierType::BUTTON3_MASK))
    })()
    .unwrap_or(false)
}

/// Is a file being dragged right now, in whatever program? Under Wayland nobody tells plumari about the mouse
/// button, but the system marks a drag for programs like this one. Call it on the main thread.
pub fn dragging() -> bool {
    // SAFETY: the display stays open as long as plumari runs, and only GTK's own thread comes here.
    unsafe {
        let screen = gdkx11::ffi::gdk_x11_get_default_xdisplay();
        !screen.is_null() && x11::xlib::XGetSelectionOwner(screen, gdkx11::ffi::gdk_x11_get_xatom_by_name(c"XdndSelection".as_ptr())) != 0
    }
}
/// The picture as it is, with its resolution. Call it on the main thread.
pub fn copy_png(png: &[u8]) -> Result<(), String> {
    use gtk::{gdk, TargetEntry, TargetFlags};
    let png = png.to_vec();
    let board = gtk::Clipboard::get(&gdk::SELECTION_CLIPBOARD);
    let ok = board.set_with_data(&[TargetEntry::new("image/png", TargetFlags::empty(), 0)], move |_, to, _| {
        to.set(&gdk::Atom::intern("image/png"), 8, &png);
    });
    if ok { Ok(()) } else { Err("clipboard refused".into()) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn whole_paths() {
        let w = ["a b.txt", "/x/y.txt", "--quick", "file:///z", ""].map(String::from);
        assert_eq!(named(&w, Path::new("/home/t")), ["/home/t/a b.txt", "/x/y.txt", "--quick", "file:///z", ""]);
        // Without a whole folder nothing changes, so plumari never starts itself again and again.
        assert_eq!(named(&w, Path::new("t")), w);
    }
    #[test]
    fn words_become_files() {
        let f = |w: &str| file(w, Path::new("/home/x"));
        assert_eq!(f("a b.pdf"), Path::new("/home/x/a b.pdf"));
        assert_eq!(f("/tmp/a.pdf"), Path::new("/tmp/a.pdf"));
        assert_eq!(f("file:///tmp/%C3%96l%20a.pdf"), Path::new("/tmp/Öl a.pdf"));
        assert_eq!(f("--quick"), Path::new(""));
    }
}
