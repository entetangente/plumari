//! New versions. They are fetched from the releases on GitHub, kept on the disk and installed at the
//! next start, so nobody is interrupted. Only packages signed with the plumari key are ever installed.
//! This is the only part of the app that talks to the network. The page decides when, see src/updates.ts.

use serde::Serialize;
use std::{fs, path::PathBuf, time::Duration};
use tauri::{async_runtime::Mutex, AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// One search at a time.
#[derive(Default)]
pub struct Busy(Mutex<()>);

#[derive(Serialize)]
pub struct Found {
    /// The version that waits for the next start.
    ready: Option<String>,
    /// There is a new version, but plumari may not replace itself where it is now.
    stuck: Option<String>,
}

fn folder(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_local_data_dir().ok()?.join("update"))
}

/// The package from an earlier search, if it is still newer than this version and intact.
fn waiting(app: &AppHandle) -> Option<(Update, Vec<u8>)> {
    let dir = folder(app)?;
    let about = fs::read(dir.join("release.json")).ok()?;
    let found = (|| {
        let update = app.updater().ok()?.restore_update(serde_json::from_slice(&about).ok()?).ok()??;
        let package = fs::read(dir.join("package")).ok()?;
        update.verify(&package).ok()?;
        Some((update, package))
    })();
    if found.is_none() {
        let _ = fs::remove_dir_all(dir);
    }
    found
}

/// Opened from a disk image or straight from Downloads, macOS runs a program from a place that cannot change.
fn replaceable() -> bool {
    #[cfg(target_os = "macos")]
    {
        let Ok(exe) = std::env::current_exe() else { return false };
        let Some(place) = exe.ancestors().nth(4) else { return false };
        return tempfile::Builder::new().prefix(".plumari").tempdir_in(place).is_ok();
    }
    // An AppImage is one file that can be exchanged. What the package manager installed belongs to it.
    #[cfg(target_os = "linux")]
    {
        let Some(place) = std::env::var_os("APPIMAGE").map(PathBuf::from) else { return false };
        let Some(dir) = place.parent() else { return false };
        // The new file is written beside the old one.
        let probe = dir.join(format!(".plumari-{}", std::process::id()));
        return fs::File::create_new(&probe).and_then(|_| fs::remove_file(&probe)).is_ok();
    }
    #[cfg(windows)]
    true
}

fn install(app: &AppHandle) -> Result<(), String> {
    if crate::store(app) {
        return Err("the Store does this".into());
    }
    let (update, package) = waiting(app).ok_or("nothing to install")?;
    // Gone before the attempt: a package that fails must not be tried again at every start.
    if let Some(dir) = folder(app) {
        fs::remove_dir_all(dir).map_err(|e| e.to_string())?;
    }
    if !replaceable() {
        return Err("not replaceable".into());
    }
    // On Windows this ends the program, and the installer opens the new one.
    update.install(package).map_err(|e| e.to_string())?;
    // app.restart() opens the new one behind all other windows, where macOS does not even load the page.
    #[cfg(target_os = "macos")]
    if let Some(bundle) = std::env::current_exe().ok().and_then(|e| e.ancestors().nth(3).map(PathBuf::from)) {
        if std::process::Command::new("/usr/bin/open").arg("-n").arg(bundle).status().is_ok_and(|s| s.success()) {
            app.cleanup_before_exit();
            std::process::exit(0);
        }
    }
    // The new one would find this one still running, and only bring it to the front.
    #[cfg(target_os = "linux")]
    tauri_plugin_single_instance::destroy(app);
    app.restart()
}

/// Called before anything is on the screen.
pub fn at_start(app: &AppHandle) {
    let _ = install(app);
}

#[tauri::command]
pub async fn update_find(app: AppHandle, busy: State<'_, Busy>) -> Result<Found, String> {
    if crate::store(&app) {
        return Err("the Store does this".into());
    }
    let _one = busy.0.lock().await;
    let updater = app.updater_builder().timeout(Duration::from_secs(30)).build().map_err(|e| e.to_string())?;
    let found = match updater.check().await {
        // Newer versions exist, but not every one comes out for Linux too.
        #[cfg(target_os = "linux")]
        Err(tauri_plugin_updater::Error::TargetNotFound(_) | tauri_plugin_updater::Error::TargetsNotFound(_)) => None,
        r => r.map_err(|e| e.to_string())?,
    };
    let Some(mut update) = found else {
        return Ok(Found { ready: None, stuck: None });
    };
    let version = update.version.clone();
    if !replaceable() {
        return Ok(Found { ready: None, stuck: Some(version) });
    }
    if waiting(&app).is_none_or(|(u, _)| u.version != version) {
        update.timeout = Some(Duration::from_secs(900));
        let package = update.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
        let dir = folder(&app).ok_or("no folder")?;
        let _ = fs::remove_dir_all(&dir);
        // The description last: without it, a half written package is ignored.
        fs::create_dir_all(&dir)
            .and_then(|_| fs::write(dir.join("package"), package))
            .and_then(|_| fs::write(dir.join("release.json"), update.raw_json.to_string()))
            .map_err(|e| e.to_string())?;
    }
    Ok(Found { ready: Some(version), stuck: None })
}

#[tauri::command]
pub async fn update_install(app: AppHandle, busy: State<'_, Busy>) -> Result<(), String> {
    let _one = busy.0.lock().await;
    install(&app)
}

/// Updates were switched off, so nothing may wait for the next start.
#[tauri::command]
pub async fn update_forget(app: AppHandle, busy: State<'_, Busy>) -> Result<(), String> {
    let _one = busy.0.lock().await;
    if let Some(dir) = folder(&app) {
        let _ = fs::remove_dir_all(dir);
    }
    Ok(())
}
