const COMMANDS: &[&str] = &[
    "ping",
    "pick_files",
    "open_fd",
    "create_document",
    "save_to_downloads",
    "take_shared",
    "share_text",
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
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
