//! Wi-Fi File Transfer commands. The server itself is `engine::wifi`; this keeps the one running server and
//! turns picked files into open handles. The screen stops it when it closes.

use std::sync::Mutex;

use engine::wifi::{Server, lan_ip};
use serde::Serialize;
use tauri::AppHandle;

use crate::jobs::{Src, cache, mime_of, open};

static SERVER: Mutex<Option<Server>> = Mutex::new(None);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Got {
    path: String,
    name: String,
    size: u64,
    mime: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    running: bool,
    url: Option<String>,
    sent: usize,
    received: Vec<Got>,
}

fn opened(app: &AppHandle, files: Vec<Src>) -> Result<Vec<(String, std::fs::File)>, String> {
    let cache = cache(app)?;
    files
        .iter()
        .map(|s| {
            open(s, &cache)
                .map(|f| (s.name.clone(), f))
                .map_err(|e| e.to_string())
        })
        .collect()
}

#[tauri::command]
pub fn wifi_start(app: AppHandle, files: Vec<Src>) -> Result<String, String> {
    wifi_stop();
    let files = opened(&app, files)?;
    let dir = cache(&app)?.join("wifi-in");
    // Files from the last session were offered for saving then; a new session starts empty.
    let _ = std::fs::remove_dir_all(&dir);
    let ip = lan_ip().map_err(|e| e.to_string())?;
    let server = Server::start(ip, files, dir).map_err(|e| e.to_string())?;
    let url = server.url().to_string();
    *SERVER.lock().unwrap() = Some(server);
    Ok(url)
}

#[tauri::command]
pub fn wifi_add(app: AppHandle, files: Vec<Src>) -> Result<(), String> {
    let files = opened(&app, files)?;
    match SERVER.lock().unwrap().as_ref() {
        Some(s) if s.running() => s.add(files).map_err(|e| e.to_string()),
        _ => Err("Sharing has stopped. Start it again.".into()),
    }
}

#[tauri::command]
pub fn wifi_status() -> Status {
    match SERVER.lock().unwrap().as_ref() {
        Some(s) => Status {
            running: s.running(),
            url: s.running().then(|| s.url().to_string()),
            sent: s.sent(),
            received: s
                .received()
                .into_iter()
                .map(|g| Got {
                    path: g.path.to_string_lossy().into_owned(),
                    mime: mime_of(&g.name),
                    name: g.name,
                    size: g.size,
                })
                .collect(),
        },
        None => Status {
            running: false,
            url: None,
            sent: 0,
            received: Vec::new(),
        },
    }
}

/// Stops listening at once; what was received stays listed (and on disk) until the next start.
#[tauri::command]
pub fn wifi_stop() {
    if let Some(s) = SERVER.lock().unwrap().as_ref() {
        s.stop();
    }
}
