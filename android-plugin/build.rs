const COMMANDS: &[&str] = &[
    "ping",
    "pick_files",
    "open_fd",
    "create_document",
    "save_to_downloads",
    "take_shared",
    "recent_files",
    "clear_recent_files",
    "share_text",
    "share_files",
    "register_listener",
    "remove_listener",
    "http",
    "tts_voices",
    "tts_speak",
    "tts_stop",
    "tts_save",
    "convert_image",
    "screen_start",
    "screen_stop",
    "screen_status",
    "torch",
    "sensor_list",
    "sensor_start",
    "sensor_stop",
    "location_start",
    "location_stop",
    "device_info",
    "open_settings",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
