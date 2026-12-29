//! What is different on Linux: desktops without a tray, X11 and Wayland, and running from an AppImage.

use gtk::{gio, glib, prelude::*};
use std::{env, path::Path, process::Command};
use tauri::{AppHandle, Manager};

/// Before anything else runs, because other threads must not read the environment meanwhile.
pub fn prepare() {
    let unset = |k: &str| env::var_os(k).is_none();
    // Under Wayland a program may neither place its window nor keep it above others, and the quick window
    // needs both. Through XWayland, which every large desktop brings along, it can.
    if unset("GDK_BACKEND") && !unset("DISPLAY") {
        env::set_var("GDK_BACKEND", "x11");
    }
    // With the driver of NVIDIA the window often stays empty otherwise.
    if unset("WEBKIT_DISABLE_DMABUF_RENDERER") && Path::new("/proc/driver/nvidia").exists() {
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

/// The bird in the bar of the system. One click opens plumari, the right button the menu.
struct Bird {
    app: AppHandle,
    name: &'static str,
    icon: ksni::Icon,
    labels: [String; 3],
}
impl ksni::Tray for Bird {
    fn id(&self) -> String {
        self.app.config().identifier.clone()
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
    fn activate(&mut self, _x: i32, _y: i32, _token: Option<String>) {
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
        if v.get::<(u32, String)>().is_some_and(|(id, _)| id == LAST.load(std::sync::atomic::Ordering::Relaxed)) {
            clicked();
        }
    });
}
/// The icon is found by the name of the program, under which the package installed it.
pub fn note(title: &str, body: &str) -> Result<(), String> {
    use std::sync::atomic::Ordering;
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
