//! The global shortcut under Wayland. There no program may listen to the keyboard of others. It asks the system
//! for a shortcut through the desktop portal, the system asks the person, and keeps and shows the keys itself.
//! Everything here runs on the main thread and never waits.

use gtk::{gio, glib, prelude::*};
use std::{
    env,
    sync::{atomic::{AtomicBool, AtomicU32, Ordering}, Mutex},
};
use tauri::{AppHandle, Emitter, Manager};

const DESK: &str = "org.freedesktop.portal.Desktop";
const PATH: &str = "/org/freedesktop/portal/desktop";
const KEYS: &str = "org.freedesktop.portal.GlobalShortcuts";

struct Portal {
    bus: gio::DBusConnection,
    version: u32,
    session: String,
    /// As the system words them, empty when the person said no.
    keys: String,
}
static NOW: Mutex<Option<Portal>> = Mutex::new(None);

pub fn wayland() -> bool {
    env::var_os("WAYLAND_DISPLAY").is_some() || env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland")
}

/// The keys as the system shows them. None when plumari listens itself.
pub fn keys() -> Option<String> {
    NOW.lock().unwrap().as_ref().map(|p| p.keys.clone())
}

fn call(bus: &gio::DBusConnection, interface: &str, method: &str, with: glib::Variant, done: impl FnOnce(Result<glib::Variant, glib::Error>) + 'static) {
    bus.call(Some(DESK), PATH, interface, method, Some(&with), None, gio::DBusCallFlags::NONE, 20_000, gio::Cancellable::NONE, done);
}

fn token() -> String {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    format!("plumari{}", NEXT.fetch_add(1, Ordering::Relaxed))
}

/// The portal answers later, with a signal. It may come before the reply to the call, so listening starts first.
fn ask(bus: &gio::DBusConnection, method: &str, with: impl FnOnce(glib::VariantDict) -> glib::Variant, done: impl FnOnce(Option<glib::VariantDict>) + 'static) {
    let token = token();
    let me = bus.unique_name().map(|n| n.trim_start_matches(':').replace('.', "_")).unwrap_or_default();
    let path = format!("{PATH}/request/{me}/{token}");
    let done = std::rc::Rc::new(std::cell::RefCell::new(Some(done)));
    let later = done.clone();
    // Each request is asked only a few times in the life of plumari, so the listener may stay.
    #[allow(deprecated)]
    bus.signal_subscribe(Some(DESK), Some("org.freedesktop.portal.Request"), Some("Response"), Some(&path), None, gio::DBusSignalFlags::NONE, move |_, _, _, _, _, v| {
        if let Some(done) = later.borrow_mut().take() {
            let ok = v.child_value(0).get::<u32>() == Some(0);
            done(ok.then(|| glib::VariantDict::new(Some(&v.child_value(1)))));
        }
    });
    let options = glib::VariantDict::new(None);
    options.insert("handle_token", &token);
    call(bus, KEYS, method, with(options), move |r| {
        if r.is_err() {
            if let Some(done) = done.borrow_mut().take() {
                done(None);
            }
        }
    });
}

/// "Alt+Shift+KeyP" becomes "ALT+SHIFT+p", as the freedesktop shortcut specification writes it.
fn wording(keys: &str) -> String {
    keys.split('+')
        .map(|k| match k {
            "Control" | "CmdOrCtrl" => "CTRL".into(),
            "Alt" => "ALT".into(),
            "Shift" => "SHIFT".into(),
            "Super" => "LOGO".into(),
            k => match k.strip_prefix("Key").or_else(|| k.strip_prefix("Digit")) {
                Some(k) => k.to_lowercase(),
                None if k.starts_with("Arrow") => k["Arrow".len()..].into(),
                None if k == "Space" || k == "Minus" || k == "Period" || k == "Comma" => k.to_lowercase(),
                None => k.into(),
            },
        })
        .collect::<Vec<String>>()
        .join("+")
}

/// GNOME answers with a sentence in its own writing, "Press <Shift><Alt>space". KDE says "Alt+Shift+Space".
fn readable(said: &str) -> String {
    let Some(from) = said.find('<') else { return said.into() };
    let keys = said[from..].split(['<', '>']).map(str::trim).filter(|k| !k.is_empty());
    keys.map(|k| k.chars().next().into_iter().flat_map(char::to_uppercase).chain(k.chars().skip(1)).collect()).collect::<Vec<String>>().join("+")
}

fn keep(app: &AppHandle, list: Option<glib::Variant>) {
    let keys = list
        .and_then(|l| l.iter().next())
        .and_then(|one| glib::VariantDict::new(Some(&one.child_value(1))).lookup::<String>("trigger_description").ok().flatten())
        .map(|k| readable(&k))
        .unwrap_or_default();
    if let Some(p) = NOW.lock().unwrap().as_mut() {
        p.keys = keys;
    }
    let _ = app.emit_to("main", "system", ());
}

/// What the person answered when the system asked for the shortcut. None when it never did.
fn answer(app: &AppHandle) -> Option<bool> {
    std::fs::read_to_string(app.path().app_config_dir().ok()?.join("shortcut")).ok().map(|s| s == "yes")
}
fn remember(app: &AppHandle, yes: bool) {
    if let Ok(dir) = app.path().app_config_dir() {
        let _ = std::fs::create_dir_all(&dir).and_then(|_| std::fs::write(dir.join("shortcut"), if yes { "yes" } else { "no" }));
    }
}

fn bind(app: &AppHandle, trigger: &str, words: &str) {
    let Some((bus, session)) = NOW.lock().unwrap().as_ref().map(|p| (p.bus.clone(), p.session.clone())) else { return };
    let Ok(session) = glib::variant::ObjectPath::try_from(session) else { return };
    let about = glib::VariantDict::new(None);
    about.insert("description", words);
    about.insert("preferred_trigger", trigger);
    let app = app.clone();
    ask(
        &bus,
        "BindShortcuts",
        move |options| {
            let one = glib::Variant::tuple_from_iter(["quick".to_variant(), about.end()]);
            glib::Variant::tuple_from_iter([session.to_variant(), glib::Variant::array_from_iter::<(String, glib::VariantDict)>([one]), "".to_variant(), options.end()])
        },
        move |r| {
            remember(&app, r.is_some());
            keep(&app, r.and_then(|d| d.lookup_value("shortcuts", None)));
        },
    );
}

/// Asks the system for the shortcut, once. `without` runs when it has no such service. Says whether this was the first time.
pub fn start(app: &AppHandle, keys: &str, words: String, without: impl FnOnce() + 'static) -> bool {
    static ASKED: AtomicBool = AtomicBool::new(false);
    if ASKED.swap(true, Ordering::Relaxed) {
        return false;
    }
    // A connection of its own: the portal wants to hear the name of the program before anything else.
    let Ok(bus) = gio::dbus_address_get_for_bus_sync(gio::BusType::Session, gio::Cancellable::NONE).and_then(|a| {
        gio::DBusConnection::for_address_sync(&a, gio::DBusConnectionFlags::AUTHENTICATION_CLIENT | gio::DBusConnectionFlags::MESSAGE_BUS_CONNECTION, None, gio::Cancellable::NONE)
    }) else {
        without();
        return true;
    };
    bus.set_exit_on_close(false);
    let id = crate::linux::id(app);
    let (app, trigger) = (app.clone(), wording(keys));
    let none = glib::VariantDict::new(None).end();
    let b = bus.clone();
    // Older portals do not know this. They find out the name by themselves, or go without.
    call(&bus, "org.freedesktop.host.portal.Registry", "Register", glib::Variant::tuple_from_iter([id.to_variant(), none]), move |_| {
        let bus = b.clone();
        call(&b, "org.freedesktop.DBus.Properties", "Get", (KEYS, "version").to_variant(), move |r| {
            let Some(version) = r.ok().and_then(|v| v.child_value(0).get::<glib::Variant>()).and_then(|v| v.get::<u32>()) else { return without() };
            session(app, bus, version, trigger, words, without);
        });
    });
    true
}

fn session(app: AppHandle, bus: gio::DBusConnection, version: u32, trigger: String, words: String, without: impl FnOnce() + 'static) {
    let b = bus.clone();
    ask(
        &b,
        "CreateSession",
        |options| {
            options.insert("session_handle_token", token());
            glib::Variant::tuple_from_iter([options.end()])
        },
        move |r| {
            let Some(session) = r.and_then(|d| d.lookup::<String>("session_handle").ok().flatten()) else { return without() };
            let a = app.clone();
            listen(&bus, "Activated", move |v| {
                // The system hands over its permission to take the keyboard.
                let token = glib::VariantDict::new(Some(&v.child_value(3))).lookup::<String>("activation_token").ok().flatten();
                crate::linux::allowed(token);
                crate::windows::toggle_quick(&a);
            });
            let a = app.clone();
            listen(&bus, "ShortcutsChanged", move |v| keep(&a, Some(v.child_value(1))));
            *NOW.lock().unwrap() = Some(Portal { bus, version, session, keys: String::new() });
            match answer(&app) {
                Some(true) => bind(&app, &trigger, &words),
                // Whoever said no is not asked at every start. The settings have a button for it.
                Some(false) => keep(&app, None),
                // The question must not come up behind plumari's own window.
                None => {
                    glib::timeout_add_local_once(std::time::Duration::from_secs(2), move || bind(&app, &trigger, &words));
                }
            }
        },
    );
}

fn listen(bus: &gio::DBusConnection, signal: &str, f: impl Fn(&glib::Variant) + 'static) {
    #[allow(deprecated)]
    bus.signal_subscribe(Some(DESK), Some(KEYS), Some(signal), Some(PATH), None, gio::DBusSignalFlags::NONE, move |_, _, _, _, _, v| f(v));
}

/// Opens the place where the system lets people change the keys. Without one, or after a no, it asks again.
pub fn configure(app: &AppHandle, keys: &str, words: &str) {
    let now = NOW.lock().unwrap().as_ref().map(|p| (p.bus.clone(), p.session.clone(), p.version, p.keys.is_empty()));
    match now {
        Some((bus, session, 2.., false)) => {
            let Ok(session) = glib::variant::ObjectPath::try_from(session) else { return };
            call(&bus, KEYS, "ConfigureShortcuts", glib::Variant::tuple_from_iter([session.to_variant(), "".to_variant(), glib::VariantDict::new(None).end()]), |_| {});
        }
        Some(_) => bind(app, &wording(keys), words),
        None => {}
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn keys_in_the_words_of_the_system() {
        assert_eq!(super::wording("Alt+Shift+Space"), "ALT+SHIFT+space");
        assert_eq!(super::wording("Control+Super+KeyP"), "CTRL+LOGO+p");
        assert_eq!(super::wording("Alt+F5"), "ALT+F5");
        assert_eq!(super::wording("Control+Digit1"), "CTRL+1");
        assert_eq!(super::readable("Drücken Sie <Shift><Alt>space"), "Shift+Alt+Space");
        assert_eq!(super::readable("Press <Control>F5"), "Control+F5");
        assert_eq!(super::readable("Alt+Shift+Space"), "Alt+Shift+Space");
    }
}
