//! Messages from the system, for the study timer. Only shown after the person has agreed to them.
//! A click on one brings plumari back.

use tauri::AppHandle;

#[cfg(target_os = "macos")]
mod system {
    use crate::windows;
    use block2::{DynBlock, RcBlock};
    use objc2::{define_class, msg_send, rc::Retained, runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject}, AnyThread, DefinedClass};
    use objc2_foundation::{NSBundle, NSError, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNAuthorizationStatus, UNMutableNotificationContent, UNNotificationRequest, UNNotificationResponse, UNNotificationSettings,
        UNUserNotificationCenter, UNUserNotificationCenterDelegate,
    };
    use std::{ptr::NonNull, sync::mpsc::channel};
    use tauri::AppHandle;

    define_class!(
        // SAFETY: a plain object that holds the app and answers clicks.
        #[unsafe(super(NSObject))]
        #[name = "PlumariNotifyClicks"]
        #[ivars = AppHandle]
        struct Clicks;

        unsafe impl NSObjectProtocol for Clicks {}
        unsafe impl UNUserNotificationCenterDelegate for Clicks {
            #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
            fn clicked(&self, _center: &UNUserNotificationCenter, _response: &UNNotificationResponse, done: &DynBlock<dyn Fn()>) {
                windows::show_main(self.ivars());
                done.call(());
            }
        }
    );

    /// Without a bundle, as in development, macOS stops the program when asked for this.
    fn center() -> Option<Retained<UNUserNotificationCenter>> {
        NSBundle::mainBundle().bundleIdentifier()?;
        Some(UNUserNotificationCenter::currentNotificationCenter())
    }

    pub fn start(app: &AppHandle) {
        let Some(center) = center() else { return };
        let this = Clicks::alloc().set_ivars(app.clone());
        // SAFETY: init of NSObject.
        let clicks: Retained<Clicks> = unsafe { msg_send![super(this), init] };
        center.setDelegate(Some(ProtocolObject::from_ref(&*clicks)));
        // The centre does not keep it, and it is needed as long as plumari runs.
        std::mem::forget(clicks);
    }

    pub fn allowed() -> &'static str {
        let Some(center) = center() else { return "denied" };
        let (tx, rx) = channel();
        center.getNotificationSettingsWithCompletionHandler(&RcBlock::new(move |s: NonNull<UNNotificationSettings>| {
            // SAFETY: valid for the time of this call.
            let _ = tx.send(unsafe { s.as_ref() }.authorizationStatus());
        }));
        match rx.recv() {
            Ok(UNAuthorizationStatus::NotDetermined) => "default",
            Ok(UNAuthorizationStatus::Authorized | UNAuthorizationStatus::Provisional) => "granted",
            _ => "denied",
        }
    }

    pub fn ask() {
        let Some(center) = center() else { return };
        let (tx, rx) = channel();
        center.requestAuthorizationWithOptions_completionHandler(
            UNAuthorizationOptions::Alert,
            &RcBlock::new(move |_: Bool, _: *mut NSError| {
                let _ = tx.send(());
            }),
        );
        let _ = rx.recv();
    }

    pub fn show(_app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
        let center = center().ok_or("no bundle")?;
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(body));
        // One name for all, so a new message replaces the old one.
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(&NSString::from_str("plumari"), &content, None);
        let (tx, rx) = channel();
        center.addNotificationRequest_withCompletionHandler(
            &request,
            Some(&RcBlock::new(move |e: *mut NSError| {
                // SAFETY: null or valid for the time of this call.
                let _ = tx.send(unsafe { e.as_ref() }.map(|e| e.localizedDescription().to_string()));
            })),
        );
        rx.recv().ok().flatten().map_or(Ok(()), Err)
    }
}

#[cfg(target_os = "windows")]
mod system {
    use crate::windows;
    use tauri::AppHandle;
    use tauri_winrt_notification::Toast;

    pub fn start(_app: &AppHandle) {}
    /// Windows needs no question. Whoever does not want messages turns them off in its settings.
    pub fn allowed() -> &'static str {
        "granted"
    }
    pub fn ask() {}
    /// In a package from the Store, Windows gives the program its name and accepts messages under no other.
    fn name() -> Option<String> {
        use windows_sys::Win32::Storage::Packaging::Appx::GetCurrentApplicationUserModelId;
        let mut text = [0u16; 130]; // APPLICATION_USER_MODEL_ID_MAX_LENGTH
        let mut len = text.len() as u32;
        // SAFETY: writes at most len characters, the last one is a zero.
        let done = unsafe { GetCurrentApplicationUserModelId(&mut len, text.as_mut_ptr()) };
        (done == 0 && len > 1).then(|| String::from_utf16_lossy(&text[..len as usize - 1]))
    }
    pub fn show(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
        let back = app.clone();
        Toast::new(&name().unwrap_or_else(|| app.config().identifier.clone()))
            .title(title)
            .text1(body)
            .sound(None)
            .on_activated(move |_| {
                windows::show_main(&back);
                Ok(())
            })
            .show()
            .map_err(|e| e.to_string())
    }
}

#[cfg(target_os = "linux")]
mod system {
    use crate::{linux, windows};
    use tauri::AppHandle;
    pub fn start(app: &AppHandle) {
        let back = app.clone();
        linux::on_note(move || windows::show_main(&back));
    }
    /// As on Windows, the system has the switch for this.
    pub fn allowed() -> &'static str {
        "granted"
    }
    pub fn ask() {}
    pub fn show(_app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
        linux::note(title, body)
    }
}

pub use system::start;

/// "default" (not asked yet), "granted" or "denied", as a web page knows it.
#[tauri::command]
pub async fn notify_allowed(ask: bool) -> String {
    // Waiting for the answer must not hold up anything else.
    tauri::async_runtime::spawn_blocking(move || {
        if ask {
            system::ask();
        }
        system::allowed().to_string()
    })
    .await
    .unwrap_or_else(|_| "denied".into())
}

#[tauri::command]
pub async fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || system::show(&app, &title, &body)).await.map_err(|e| e.to_string())?
}
