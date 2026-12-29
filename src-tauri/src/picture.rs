//! Puts a picture on the clipboard with its real size. The web view would drop the resolution,
//! and a formula made for 12 pt text would arrive in other programs many times too large.

use tauri::ipc::{InvokeBody, Request};

#[cfg(target_os = "macos")]
fn put(_app: &tauri::AppHandle, png: &[u8]) -> Result<(), String> {
    use objc2::AnyThread;
    use objc2_app_kit::{NSBitmapImageRep, NSPasteboard, NSPasteboardTypePNG, NSPasteboardTypeTIFF};
    use objc2_foundation::NSData;
    let data = NSData::with_bytes(png);
    let picture = NSBitmapImageRep::initWithData(NSBitmapImageRep::alloc(), &data).ok_or("not a picture")?;
    let board = NSPasteboard::generalPasteboard();
    board.clearContents();
    // SAFETY: constants of the system.
    let (as_png, as_tiff) = unsafe { (NSPasteboardTypePNG, NSPasteboardTypeTIFF) };
    if !board.setData_forType(Some(&data), as_png) {
        return Err("clipboard refused".into());
    }
    // Older programs only take TIFF.
    board.setData_forType(picture.TIFFRepresentation().as_deref(), as_tiff);
    Ok(())
}

#[cfg(windows)]
fn put(app: &tauri::AppHandle, png: &[u8]) -> Result<(), String> {
    use tauri::Manager;
    use windows_sys::Win32::Foundation::GlobalFree;
    use windows_sys::Win32::System::{
        DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard, RegisterClipboardFormatW, SetClipboardData},
        Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE},
    };
    const CF_DIB: u32 = 8;
    unsafe fn give(format: u32, bytes: &[u8]) -> bool {
        let mem = GlobalAlloc(GMEM_MOVEABLE, bytes.len());
        if mem.is_null() {
            return false;
        }
        let to = GlobalLock(mem);
        if to.is_null() {
            GlobalFree(mem);
            return false;
        }
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), to.cast(), bytes.len());
        GlobalUnlock(mem);
        // From here on the memory belongs to the clipboard, unless it refuses.
        let ok = !SetClipboardData(format, mem).is_null();
        if !ok {
            GlobalFree(mem);
        }
        ok
    }
    let bitmap = dib(png)?;
    let owner = app.get_webview_window("main").ok_or("no window")?.hwnd().map_err(|e| e.to_string())?;
    let name: Vec<u16> = "PNG\0".encode_utf16().collect();
    // SAFETY: the clipboard is closed on every way out, and the memory is handled in give().
    unsafe {
        // Another program may hold it for a moment.
        if !(0..10).any(|_| OpenClipboard(owner.0 as _) != 0 || { std::thread::sleep(std::time::Duration::from_millis(20)); false }) {
            return Err("clipboard is busy".into());
        }
        EmptyClipboard();
        let a = give(RegisterClipboardFormatW(name.as_ptr()), png);
        let b = give(CF_DIB, &bitmap);
        CloseClipboard();
        if a || b { Ok(()) } else { Err("clipboard refused".into()) }
    }
}

#[cfg(target_os = "linux")]
fn put(_app: &tauri::AppHandle, png: &[u8]) -> Result<(), String> {
    crate::linux::copy_png(png)
}

/// Pixels per metre, which stand right behind the head of the file.
#[cfg(any(windows, test))]
fn density(png: &[u8]) -> u32 {
    match png.get(37..45) {
        Some([b'p', b'H', b'Y', b's', a, b, c, d]) => u32::from_be_bytes([*a, *b, *c, *d]),
        _ => 0,
    }
}

/// The picture as a Windows bitmap: a head of 40 bytes, then the rows from bottom to top in blue, green, red.
#[cfg(any(windows, test))]
fn dib(png: &[u8]) -> Result<Vec<u8>, String> {
    let i = tauri::image::Image::from_bytes(png).map_err(|e| e.to_string())?;
    let (w, h, ppm) = (i.width() as usize, i.height() as usize, density(png));
    let row = (w * 3).next_multiple_of(4);
    let mut out = Vec::with_capacity(40 + row * h);
    for v in [40, w as u32, h as u32, 1 | 24 << 16, 0, (row * h) as u32, ppm, ppm, 0, 0] {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for line in i.rgba().chunks_exact((w * 4).max(1)).rev() {
        for p in line.chunks_exact(4) {
            // Clear areas become white.
            let on = |c: u8| (255 - (255 - c as u32) * p[3] as u32 / 255) as u8;
            out.extend_from_slice(&[on(p[2]), on(p[1]), on(p[0])]);
        }
        out.resize(out.len() + row - w * 3, 0);
    }
    Ok(out)
}

/// Runs on the main thread, because macOS and the window of Windows expect that.
#[tauri::command]
pub fn copy_picture(app: tauri::AppHandle, request: Request) -> Result<(), String> {
    let InvokeBody::Raw(png) = request.body() else { return Err("no data".into()) };
    put(&app, png)
}

#[cfg(test)]
mod tests {
    #[test]
    fn bitmap_keeps_size_and_colours() {
        let png = include_bytes!("../icons/32x32.png");
        let d = super::dib(png).unwrap();
        assert_eq!(d.len(), 40 + 96 * 32);
        assert_eq!(&d[4..8], &32u32.to_le_bytes());
        // The corner of the icon is clear.
        assert_eq!(&d[40..43], &[255, 255, 255]);
        let mut with = png[..33].to_vec();
        with.extend_from_slice(b"\0\0\0\x09pHYs\0\0\x5c\x46\0\0\x5c\x46\x01");
        assert_eq!(super::density(&with), 23622);
    }
}
