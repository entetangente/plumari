//! Lets the page ask the language model of model.rs. Together with update.rs this is all of plumari that
//! talks to the network, and it does so only after a click on "Laden".

use crate::model::{Model, Part, State as Now};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};

/// Gemma 4 E4B by Google (Apache 2.0), made smaller by Unsloth.
static WEIGHTS: Part = Part {
    url: "https://huggingface.co/unsloth/gemma-4-E4B-it-qat-GGUF/resolve/main/gemma-4-E4B-it-qat-UD-Q4_K_XL.gguf?download=true",
    bytes: 4_215_695_776,
    sha256: "df0fd4ee07072c607c29a0a1cb4f98918426cca12f45a2776bdd6ee6d09a4de3",
};

// llama.cpp (MIT), the packages of the project itself: https://github.com/ggml-org/llama.cpp/releases
#[cfg(all(target_os = "macos", target_arch = "aarch64"))]
const ENGINE: Option<&Part> = Some(&Part { url: "https://github.com/ggml-org/llama.cpp/releases/download/b12939/llama-b12939-bin-macos-arm64.tar.gz", bytes: 17_064_534, sha256: "040040768b96fb282c6529b8df45d4b09e63bfb94e895d550c2ef1bf3143a917" });
#[cfg(all(windows, target_arch = "x86_64"))]
const ENGINE: Option<&Part> = Some(&Part { url: "https://github.com/ggml-org/llama.cpp/releases/download/b12939/llama-b12939-bin-win-cpu-x64.zip", bytes: 25_586_205, sha256: "68a6b1fa1c3ed2ee6e0944fb2b377b6f751c6f6942d45d12ba186773332978be" });
#[cfg(not(any(all(target_os = "macos", target_arch = "aarch64"), all(windows, target_arch = "x86_64"))))]
const ENGINE: Option<&Part> = None;

pub struct Ai(Arc<Model>);

pub fn start(app: &AppHandle) -> tauri::Result<()> {
    let handle = app.clone();
    let model = Model::new(app.path().app_local_data_dir()?.join("model"), &WEIGHTS, ENGINE, Box::new(move || {
        let _ = handle.emit("ai", ());
    }));
    model.end_old();
    app.manage(Ai(model));
    Ok(())
}
pub fn end(app: &AppHandle) {
    if let Some(ai) = app.try_state::<Ai>() {
        ai.0.end();
    }
}

async fn aside<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ai_state(ai: State<'_, Ai>) -> Result<Now, String> {
    let m = ai.0.clone();
    aside(move || m.state()).await
}
#[tauri::command]
pub fn ai_load(ai: State<'_, Ai>) {
    ai.0.load();
}
#[tauri::command]
pub fn ai_stop(ai: State<'_, Ai>) {
    ai.0.halt();
}
#[tauri::command]
pub async fn ai_remove(ai: State<'_, Ai>) -> Result<(), String> {
    let m = ai.0.clone();
    aside(move || m.remove()).await?
}
#[tauri::command]
pub async fn ai_ask(ai: State<'_, Ai>, system: String, user: String, grammar: String) -> Result<String, String> {
    let m = ai.0.clone();
    aside(move || m.ask(&system, &user, &grammar)).await?
}
