fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
        "save_begin", "save_chunk", "save_end", "save_cancel", "reveal", "opened_take", "opened_read", "opened_done", "hide_quick", "open_in_main", "set_shortcut", "set_labels", "ready",
        "update_find", "update_install", "update_forget", "open_idea", "open_imprint", "open_source", "notify_allowed", "notify", "copy_picture",
        "ai_state", "ai_load", "ai_stop", "ai_remove", "ai_ask", "system_state", "system_keys", "system_menu",
        "hand_dropped", "hand_pasted", "hand_picture",
    ])))
    .expect("tauri build failed");
}
