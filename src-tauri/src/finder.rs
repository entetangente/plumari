//! "Mit plumari öffnen" in the right-click menu of the Finder, a service named in mac/services.plist.
//! The system starts plumari when needed and hands over the files on a pasteboard, all marked ones at once.

use objc2::{define_class, msg_send, rc::Retained, runtime::NSObject, AnyThread, DefinedClass};
use objc2_app_kit::{NSPasteboard, NSPasteboardTypeFileURL, NSRegisterServicesProvider, NSUpdateDynamicServices};
use objc2_foundation::{NSString, NSURL};
use std::path::PathBuf;
use tauri::AppHandle;

define_class!(
    // SAFETY: a plain object that holds the app and takes files.
    #[unsafe(super(NSObject))]
    #[name = "PlumariFinder"]
    #[ivars = AppHandle]
    struct Finder;

    impl Finder {
        #[unsafe(method(openFiles:userData:error:))]
        fn open_files(&self, board: &NSPasteboard, _data: Option<&NSString>, _error: *mut *mut NSString) {
            crate::arrive(self.ivars(), files(board));
        }
    }
);

fn files(board: &NSPasteboard) -> Vec<PathBuf> {
    let Some(items) = board.pasteboardItems() else { return Vec::new() };
    // SAFETY: a constant of the system.
    let kind = unsafe { NSPasteboardTypeFileURL };
    let path = |url: Retained<NSString>| Some(PathBuf::from(NSURL::URLWithString(&url)?.path()?.to_string()));
    items.iter().filter_map(|i| i.stringForType(kind)).filter_map(path).collect()
}

/// Call once on the main thread.
pub fn start(app: &AppHandle) {
    let Some(name) = app.config().product_name.as_deref() else { return };
    let this = Finder::alloc().set_ivars(app.clone());
    // SAFETY: init of NSObject.
    let finder: Retained<Finder> = unsafe { msg_send![super(this), init] };
    // SAFETY: the object answers to the message in mac/services.plist, and the name is the one given there.
    unsafe { NSRegisterServicesProvider(Some(&finder), &NSString::from_str(name)) };
    // Needed as long as plumari runs.
    std::mem::forget(finder);
    // After an update the system would otherwise notice the entry only at the next login.
    NSUpdateDynamicServices();
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2::runtime::ProtocolObject;
    use objc2_app_kit::{NSPasteboardItem, NSPasteboardWriting};
    use objc2_foundation::NSArray;

    #[test]
    fn all_marked_files_arrive() {
        let urls = ["file:///tmp/foto.jpg", "file:///tmp/%C3%84rger%20&%20Co,%20100%20%25.jpg", "file:///tmp/etwas.xyz"];
        let items: Vec<Retained<ProtocolObject<dyn NSPasteboardWriting>>> = urls
            .iter()
            .map(|url| {
                let item = NSPasteboardItem::new();
                // SAFETY: a constant of the system.
                assert!(item.setString_forType(&NSString::from_str(url), unsafe { NSPasteboardTypeFileURL }));
                ProtocolObject::from_retained(item)
            })
            .collect();
        let board = NSPasteboard::pasteboardWithUniqueName();
        board.clearContents();
        assert!(files(&board).is_empty());
        assert!(board.writeObjects(&NSArray::from_retained_slice(&items)));
        assert_eq!(files(&board), ["/tmp/foto.jpg", "/tmp/Ärger & Co, 100 %.jpg", "/tmp/etwas.xyz"].map(PathBuf::from));
    }
}
