//! Saves results into the Downloads folder, in pieces, so large videos do not fill the memory twice.
//! The web view can only write new files there. It cannot read, replace or choose another place.

use std::{
    collections::HashMap,
    fs::{File, OpenOptions},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};
use tauri::{ipc::InvokeBody, AppHandle, Manager, State};

#[derive(Default)]
pub struct Saves {
    next: AtomicU32,
    open: Mutex<HashMap<u32, (File, PathBuf)>>,
    done: Mutex<Vec<PathBuf>>,
}

/// Only a plain file name: no folders, no hidden files, nothing Windows refuses.
fn clean(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| if c.is_control() || r#"/\:*?"<>|"#.contains(c) { '-' } else { c })
        .take(180)
        .collect();
    let s = s.trim().trim_start_matches('.').trim_end_matches('.').to_string();
    if s.is_empty() { "plumari".into() } else { s }
}

/// "report.pdf", then "report 2.pdf". create_new makes sure that nothing is ever overwritten.
fn create(dir: &Path, name: &str) -> std::io::Result<(File, PathBuf)> {
    let p = Path::new(name);
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("plumari");
    let ext = p.extension().and_then(|s| s.to_str()).map(|e| format!(".{e}")).unwrap_or_default();
    for n in 1..1000 {
        let path = dir.join(if n == 1 { format!("{stem}{ext}") } else { format!("{stem} {n}{ext}") });
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(f) => return Ok((f, path)),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(ErrorKind::AlreadyExists.into())
}

#[tauri::command]
pub fn save_begin(app: AppHandle, saves: State<Saves>, name: String) -> Result<u32, String> {
    // Smaller Linux desktops name no such folder.
    let dir = app.path().download_dir().or_else(|_| app.path().home_dir().map(|h| h.join("Downloads"))).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = create(&dir, &clean(&name)).map_err(|e| e.to_string())?;
    let id = saves.next.fetch_add(1, Ordering::Relaxed);
    saves.open.lock().unwrap().insert(id, file);
    Ok(id)
}

#[tauri::command]
pub fn save_chunk(request: tauri::ipc::Request, saves: State<Saves>) -> Result<(), String> {
    let id: u32 = request.headers().get("x-save-id").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok()).ok_or("no id")?;
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no data".into()) };
    let mut open = saves.open.lock().unwrap();
    let (file, _) = open.get_mut(&id).ok_or("unknown id")?;
    file.write_all(bytes).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_end(saves: State<Saves>, id: u32) -> Result<String, String> {
    let (file, path) = saves.open.lock().unwrap().remove(&id).ok_or("unknown id")?;
    file.sync_all().map_err(|e| e.to_string())?;
    saves.done.lock().unwrap().push(path.clone());
    Ok(path.to_string_lossy().into_owned())
}

/// Removes a file that could not be finished. Only ever one that plumari has just created.
#[tauri::command]
pub fn save_cancel(saves: State<Saves>, id: u32) {
    if let Some((file, path)) = saves.open.lock().unwrap().remove(&id) {
        drop(file);
        let _ = std::fs::remove_file(path);
    }
}

/// Shows a file in the Finder or Explorer, only one that was saved since the start.
#[tauri::command]
pub fn reveal(saves: State<Saves>, path: PathBuf) -> Result<(), String> {
    if !saves.done.lock().unwrap().contains(&path) {
        return Err("unknown file".into());
    }
    #[cfg(target_os = "macos")]
    let run = Command::new("/usr/bin/open").arg("-R").arg(&path).spawn();
    #[cfg(target_os = "windows")]
    let run = Command::new("explorer").arg("/select,").arg(&path).spawn();
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let run = crate::linux::outside(&mut Command::new("xdg-open")).arg(path.parent().unwrap_or(&path)).spawn();
    run.map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_in_the_folder() {
        assert_eq!(clean("../../.ssh/config"), "-..-.ssh-config");
        assert_eq!(clean("Bericht: März.pdf"), "Bericht- März.pdf");
        assert_eq!(clean("..."), "plumari");
        assert!(!clean("a/b\\c").contains(['/', '\\']));
    }

    #[test]
    fn nothing_is_overwritten() {
        let dir = std::env::temp_dir().join(format!("plumari-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (_, a) = create(&dir, "x.txt").unwrap();
        let (_, b) = create(&dir, "x.txt").unwrap();
        assert!(a.ends_with("x.txt") && b.ends_with("x 2.txt"));
        std::fs::remove_file(a).unwrap();
        std::fs::remove_file(b).unwrap();
        std::fs::remove_dir(&dir).unwrap();
    }
}
