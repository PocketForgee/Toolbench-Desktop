//! The native bridge. Its commands have the names the Android app's Kotlin plugin uses, so the shared pages call both.

#[cfg(windows)]
pub mod desktop;

use serde::{Deserialize, Serialize};
use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ping {
    pub platform: String,
}

#[tauri::command]
fn ping() -> Ping {
    Ping {
        platform: "desktop".into(),
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let b = Builder::new("toolkit");
    #[cfg(windows)]
    let b = b.invoke_handler(tauri::generate_handler![
        ping,
        desktop::pick_files,
        desktop::open_fd,
        desktop::create_document,
        desktop::save_to_downloads,
        desktop::take_shared,
        desktop::recent_files,
        desktop::clear_recent_files,
        desktop::http,
        desktop::convert_image,
        desktop::tts_save,
        desktop::device_info,
    ]);
    #[cfg(not(windows))]
    let b = b.invoke_handler(tauri::generate_handler![ping]);
    b.build()
}
