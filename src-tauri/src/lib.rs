/// Engine version, so the UI can show which engine a build carries.
#[tauri::command]
fn engine_version() -> String {
    engine::version()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_toolkit::init())
        .invoke_handler(tauri::generate_handler![engine_version])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
