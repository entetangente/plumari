//! The entry in the program menu and on the right mouse button, for the AppImage. The package for Debian and
//! Ubuntu brings the same files along, filled in by scripts/linux/deb.sh. An AppImage is only one file, so
//! plumari adds them for this person when asked to, and takes exactly these away again.

use std::{env, fs, path::{Path, PathBuf}, process::Command};
use gtk::{gio::AppInfo, prelude::AppInfoExt};
use tauri::AppHandle;

const TYPES: &str = include_str!("../linux/types.txt");

const PICTURES: [(&str, &[u8]); 4] = [
    ("32x32", include_bytes!("../icons/32x32.png")),
    ("64x64", include_bytes!("../icons/64x64.png")),
    ("128x128", include_bytes!("../icons/128x128.png")),
    ("256x256", include_bytes!("../icons/128x128@2x.png")),
];

/// The program that opens each kind of file now.
fn standard() -> Vec<(&'static str, AppInfo)> {
    TYPES.lines().filter_map(|t| Some((t, AppInfo::default_for_type(t, false)?))).collect()
}

/// The rules of the desktop entry format: in quotes, and these four marked. A percent sign stands twice.
fn quoted(path: &Path) -> Option<String> {
    let p = path.to_str().filter(|p| !p.contains(['\n', '\r']))?;
    let mut out = String::from("\"");
    for c in p.chars() {
        match c {
            // Read twice: once as a text of the file, once as a command.
            '\\' => out.push_str(r"\\\\"),
            '"' | '`' | '$' => out.extend([r"\\", c.encode_utf8(&mut [0; 4])]),
            '%' => out.push_str("%%"),
            c => out.push(c),
        }
    }
    out.push('"');
    Some(out)
}

pub struct Entry {
    data: PathBuf,
    id: &'static str,
    name: &'static str,
    program: &'static str,
    me: PathBuf,
}
impl Entry {
    /// None when plumari was not started from an AppImage.
    pub fn of(app: &AppHandle) -> Option<Entry> {
        let me = PathBuf::from(env::var_os("APPIMAGE")?);
        let data = env::var_os("XDG_DATA_HOME").map(PathBuf::from).filter(|p| p.is_absolute()).or_else(|| Some(PathBuf::from(env::var_os("HOME")?).join(".local/share")))?;
        let id = crate::linux::id(app);
        let (name, program) = if id.ends_with(".test") { ("plumari Test", "plumari-test") } else { ("plumari", "plumari") };
        me.is_file().then_some(Entry { data, id, name, program, me })
    }
    fn desktop(&self) -> PathBuf {
        self.data.join(format!("applications/{}.desktop", self.id))
    }
    /// "Open with" has an entry of its own. Where the system names no standard program, the file managers take the
    /// first name in the alphabet, and plumari must not become the program for PDFs just by being there.
    fn open_with(&self) -> String {
        format!("zz-{}.desktop", self.id)
    }
    fn texts(&self) -> Option<[(PathBuf, String); 4]> {
        let exec = quoted(&self.me)?;
        let types: String = TYPES.lines().flat_map(|t| [t, ";"]).collect();
        let fill = |s: &str| s.replace("{name}", self.name).replace("{id}", self.id).replace("{program}", self.program).replace("{types}", &types).replace("{exec}", &exec);
        Some([
            (self.data.join(format!("kio/servicemenus/{}.desktop", self.id)), fill(include_str!("../linux/kde.desktop"))),
            (self.data.join(format!("nemo/actions/{}.nemo_action", self.id)), fill(include_str!("../linux/nemo.nemo_action"))),
            (self.data.join("applications").join(self.open_with()), fill(include_str!("../linux/open.desktop"))),
            // The last one, because it says that all are there.
            (self.desktop(), fill(include_str!("../linux/plumari.desktop"))),
        ])
    }
    fn pictures(&self) -> impl Iterator<Item = (PathBuf, &'static [u8])> + '_ {
        PICTURES.iter().map(|(size, png)| (self.data.join(format!("icons/hicolor/{size}/apps/{}.png", self.id)), *png))
    }
    pub fn there(&self) -> bool {
        self.desktop().is_file()
    }
    pub fn add(&self) -> Result<(), String> {
        let texts = self.texts().ok_or("unusual path")?;
        let before = standard();
        for (path, data) in self.pictures().map(|(p, d)| (p, d.to_vec())).chain(texts.map(|(p, s)| (p, s.into_bytes()))) {
            fs::create_dir_all(path.parent().ok_or("no folder")?).and_then(|_| fs::write(&path, data)).map_err(|e| e.to_string())?;
            // KDE asks before it runs a service menu that is not marked as a program.
            if path.components().any(|c| c.as_os_str() == "servicemenus") {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o755));
            }
        }
        self.tell();
        self.give_back(before);
        Ok(())
    }
    /// Entries of this person come before those of the system, whatever their name. So the programs that opened
    /// a kind of file until now are written down as the chosen ones, where plumari would have taken their place.
    fn give_back(&self, before: Vec<(&str, AppInfo)>) {
        let (me, mine) = (self.open_with(), |t: &str| AppInfo::all_for_type(t).iter().any(|a| a.id().is_some_and(|i| i == self.open_with())));
        // The list of programs is read anew a moment after the files have changed.
        for _ in 0..30 {
            if mine("application/pdf") {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        for (kind, old) in before {
            if old.id().is_some_and(|i| i != me) && AppInfo::default_for_type(kind, false).and_then(|a| a.id()).is_some_and(|i| i == me) {
                let _ = old.set_as_default_for_type(kind);
            }
        }
    }
    pub fn remove(&self) -> Result<(), String> {
        let texts = self.texts().ok_or("unusual path")?;
        for path in texts.into_iter().map(|x| x.0).chain(self.pictures().map(|x| x.0)) {
            match fs::remove_file(&path) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.to_string()),
                _ => {}
            }
        }
        self.tell();
        Ok(())
    }
    /// The AppImage was moved, or this version has a newer entry.
    pub fn keep_up(&self) {
        if let Some([.., (path, text)]) = self.texts() {
            if fs::read_to_string(path).is_ok_and(|old| old != text) {
                let _ = self.add();
            }
        }
    }
    /// File managers find the kinds of files in a list. Without this program they make it at the next login.
    fn tell(&self) {
        let _ = crate::linux::outside(&mut Command::new("update-desktop-database")).arg("-q").arg(self.data.join("applications")).status();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths_stay_one_word() {
        let q = |p: &str| quoted(Path::new(p)).unwrap();
        assert_eq!(q("/home/a b/Öl 100%.AppImage"), "\"/home/a b/Öl 100%%.AppImage\"");
        assert_eq!(q(r#"/a$(x)`"\"#), r#""/a\\$(x)\\`\\"\\\\""#);
        assert!(quoted(Path::new("/a\nExec=evil")).is_none());
    }

    #[test]
    fn all_is_added_and_removed() {
        let data = env::temp_dir().join(format!("plumari-entry-{}", std::process::id()));
        fs::create_dir_all(&data).unwrap();
        let me = data.join("plumari.AppImage");
        fs::write(&me, "").unwrap();
        let mut e = Entry { data: data.clone(), id: "app.plumari.plumari", name: "plumari", program: "plumari", me };
        assert!(!e.there());
        e.keep_up();
        assert!(!e.there(), "never without being asked");
        e.add().unwrap();
        assert!(e.there());
        let text = fs::read_to_string(e.desktop()).unwrap();
        assert!(!text.contains('{') && !text.contains("MimeType") && text.contains("plumari.AppImage\" %F"));
        let text = fs::read_to_string(data.join("applications/zz-app.plumari.plumari.desktop")).unwrap();
        assert!(!text.contains('{') && text.contains("application/pdf;") && text.contains("plumari.AppImage\" %F"));
        e.me = data.join("moved.AppImage");
        e.keep_up();
        assert!(fs::read_to_string(e.desktop()).unwrap().contains("moved.AppImage"));
        e.remove().unwrap();
        e.remove().unwrap();
        assert!(!e.there() && e.pictures().all(|p| !p.0.exists()));
        fs::remove_dir_all(data).unwrap();
    }
}
