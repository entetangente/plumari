//! Opens the form for a new idea on GitHub in the browser, filled in. The text is part of the address, so
//! GitHub gets it as soon as the page opens; it becomes public only when the person submits it there.
//! The page hands over the text only, never an address. The legal notice and the source code open the same way.

use std::process::Command;
use tauri::Url;

const NEW: &str = "https://github.com/entetangente/plumari/issues/new";
/// Windows and older browsers cut longer addresses.
const LONGEST: usize = 2000;

/// Our own address, so the page behind it can change without a new version.
const IMPRINT: &str = "https://impressum.plumari.app";
const SOURCE: &str = "https://github.com/entetangente/plumari";

/// The address, and whether the text fitted into it.
fn address(title: &str, body: &str) -> (Url, bool) {
    let with = |body: &str| {
        let mut url = Url::parse(NEW).expect("fixed address");
        url.query_pairs_mut().append_pair("title", title).append_pair("body", body);
        url
    };
    let full = with(body);
    if full.as_str().len() <= LONGEST { (full, true) } else { (with(""), false) }
}

/// Returns false when the text was too long for the address and has to be pasted.
#[tauri::command]
pub fn open_idea(title: String, body: String) -> Result<bool, String> {
    let title: String = title.chars().take(120).collect();
    let (url, fits) = address(&title, &body);
    browse(url.as_str()).map(|_| fits)
}

#[tauri::command]
pub fn open_imprint() -> Result<(), String> {
    browse(IMPRINT)
}

#[tauri::command]
pub fn open_source() -> Result<(), String> {
    browse(SOURCE)
}

/// Only for the fixed addresses of this file.
fn browse(url: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let run = Command::new("/usr/bin/open").arg(url).spawn();
    #[cfg(target_os = "windows")]
    let run = Command::new("rundll32").arg("url.dll,FileProtocolHandler").arg(url).spawn();
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let run = crate::linux::outside(&mut Command::new("xdg-open")).arg(url).spawn();
    run.map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_cannot_leave_the_form() {
        let (url, fits) = address("Idee: a&b=c#d", "Zeile 1\n\"x\" & calc.exe");
        assert!(fits && url.as_str().starts_with("https://github.com/entetangente/plumari/issues/new?title="));
        assert!(!url.as_str().contains(['"', ' ', '\n', '#']));
        assert_eq!(url.query_pairs().count(), 2);
    }

    #[test]
    fn long_text_is_left_for_pasting() {
        let (url, fits) = address(&"ä".repeat(120), &"ü".repeat(3000));
        assert!(!fits && url.as_str().len() <= LONGEST);
    }
}
