//! What the settings have to know about the system on Linux. Elsewhere there is nothing to say.

use serde::Serialize;
use tauri::AppHandle;

#[derive(Serialize, Default)]
pub struct System {
    /// The keys of the quick window, when the system keeps them and not plumari. Empty when it has none yet.
    keys: Option<String>,
    /// Is plumari in the program menu? Only asked for an AppImage.
    menu: Option<bool>,
    /// Installed as a package, so new versions come by hand.
    package: bool,
}

#[tauri::command(async)]
pub fn system_state(app: AppHandle) -> System {
    #[cfg(target_os = "linux")]
    {
        let entry = crate::entry::Entry::of(&app);
        System { keys: crate::keys::keys(), menu: entry.as_ref().map(|e| e.there()), package: entry.is_none() }
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        System::default()
    }
}

/// Lets the person choose the keys in the system.
#[tauri::command]
pub fn system_keys(app: AppHandle, keys: String) {
    #[cfg(target_os = "linux")]
    crate::keys::configure(&app, &keys, &crate::windows::quick_words());
    #[cfg(not(target_os = "linux"))]
    let _ = (app, keys);
}

#[tauri::command(async)]
pub fn system_menu(app: AppHandle, on: bool) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let e = crate::entry::Entry::of(&app).ok_or("no AppImage")?;
        if on { e.add() } else { e.remove() }
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (app, on);
        Err("not on this system".into())
    }
}
