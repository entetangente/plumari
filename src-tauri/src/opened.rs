//! Files that plumari was started with: a right click in the Explorer, or "Open with". The system names them
//! on the command line. The web view gets their names and content, but it can neither ask for another file
//! nor see where these ones are.

use serde::Serialize;
use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{ipc::Response, State};

const CHUNK: u64 = 8 * 1024 * 1024;

#[derive(Default)]
struct Files {
    next: u32,
    /// Named by the system, but not fetched by the page yet.
    new: Vec<u32>,
    all: Vec<(u32, PathBuf)>,
}
#[derive(Default)]
pub struct Opened(Mutex<Files>);

#[derive(Serialize)]
pub struct Item {
    id: u32,
    name: String,
    size: u64,
    /// Milliseconds since 1970, as in the web view.
    modified: u64,
}

impl Opened {
    /// Takes the files out of the words of a command line. Says whether there were any.
    pub fn add(&self, args: impl IntoIterator<Item = PathBuf>) -> bool {
        // The system always gives the whole path. Anything else is an option, not a file.
        let files: Vec<PathBuf> = args.into_iter().filter(|p| p.is_absolute() && p.is_file()).collect();
        let mut all = self.0.lock().unwrap();
        for path in &files {
            let id = all.next;
            all.next += 1;
            all.new.push(id);
            all.all.push((id, path.clone()));
        }
        !files.is_empty()
    }
    /// Files that arrived another way. The page gets them at once, and nobody else hears of them.
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    pub fn hand(&self, files: Vec<PathBuf>) -> Vec<Item> {
        let mut all = self.0.lock().unwrap();
        files.into_iter().map(|path| {
            let id = all.next;
            all.next += 1;
            let it = item(id, &path);
            all.all.push((id, path));
            it
        }).collect()
    }
    fn take(&self) -> Vec<Item> {
        let mut all = self.0.lock().unwrap();
        let new = std::mem::take(&mut all.new);
        all.all.iter().filter(|(id, _)| new.contains(id)).map(|(id, path)| item(*id, path)).collect()
    }
    fn path(&self, id: u32) -> Option<PathBuf> {
        self.0.lock().unwrap().all.iter().find(|x| x.0 == id).map(|x| x.1.clone())
    }
    fn done(&self, id: u32) {
        self.0.lock().unwrap().all.retain(|x| x.0 != id);
    }
}

fn item(id: u32, path: &Path) -> Item {
    let meta = path.metadata().ok();
    let modified = meta.as_ref().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok());
    Item {
        id,
        name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        size: meta.map_or(0, |m| m.len()),
        modified: modified.map_or(0, |d| d.as_millis() as u64),
    }
}

fn piece(path: &Path, at: u64) -> std::io::Result<Vec<u8>> {
    let mut file = File::open(path)?;
    file.seek(SeekFrom::Start(at))?;
    let mut out = Vec::new();
    file.take(CHUNK).read_to_end(&mut out)?;
    Ok(out)
}

// All of these may wait for a slow disk or for a file that is still in the cloud, so none runs on the main thread.
#[tauri::command(async)]
pub fn opened_take(opened: State<Opened>) -> Vec<Item> {
    opened.take()
}
/// The next piece of a file, empty at its end.
#[tauri::command(async)]
pub fn opened_read(opened: State<Opened>, id: u32, at: u64) -> Result<Response, String> {
    let path = opened.path(id).ok_or("unknown file")?;
    piece(&path, at).map(Response::new).map_err(|e| e.to_string())
}
#[tauri::command(async)]
pub fn opened_done(opened: State<Opened>, id: u32) {
    opened.done(id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_files_named_by_the_system() {
        let dir = std::env::temp_dir().join(format!("plumari-opened-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("Ärger & Co, 100 %.txt");
        std::fs::write(&file, "hallo").unwrap();
        let o = Opened::default();
        assert!(!o.add(["--quick", "", "Cargo.toml", "/UPDATE"].map(PathBuf::from)));
        assert!(!o.add([dir.clone(), dir.join("missing.txt")]));
        assert!(o.take().is_empty());

        assert!(o.add([PathBuf::from("--x"), file.clone()]));
        let list = o.take();
        assert_eq!((list.len(), list[0].name.as_str(), list[0].size), (1, "Ärger & Co, 100 %.txt", 5));
        assert!(list[0].modified > 0);
        assert!(o.take().is_empty(), "nothing arrives twice");
        let path = o.path(list[0].id).unwrap();
        assert_eq!(piece(&path, 0).unwrap(), b"hallo");
        assert_eq!(piece(&path, 3).unwrap(), b"lo");
        assert!(piece(&path, 5).unwrap().is_empty());
        o.done(list[0].id);
        assert!(o.path(list[0].id).is_none());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
