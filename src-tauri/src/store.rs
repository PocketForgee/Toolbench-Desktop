//! Typed commands over the engine's SQLite store (crates/engine/src/db.rs).

use engine::db::{Db, Entry, Pipeline, Recent, Series};
use std::sync::Mutex;
use tauri::State;

pub struct Store(pub Mutex<Db>);

type R<T> = Result<T, String>;

fn with<T>(s: &State<Store>, f: impl FnOnce(&Db) -> Result<T, engine::db::Error>) -> R<T> {
    let db =
        s.0.lock()
            .map_err(|_| "The data store is busy. Try again.".to_string())?;
    f(&db).map_err(|e| e.to_string())
}

fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[tauri::command]
pub fn recents(s: State<Store>) -> R<Vec<Recent>> {
    with(&s, |d| d.recents())
}
#[tauri::command]
pub fn touch_recent(s: State<Store>, id: String) -> R<()> {
    with(&s, |d| d.touch(&id, now()))
}
#[tauri::command]
pub fn clear_recents(s: State<Store>) -> R<()> {
    with(&s, |d| d.clear_recents())
}
#[tauri::command]
pub fn pins(s: State<Store>) -> R<Vec<String>> {
    with(&s, |d| d.pins())
}
#[tauri::command]
pub fn toggle_pin(s: State<Store>, id: String) -> R<bool> {
    with(&s, |d| d.toggle_pin(&id))
}
#[tauri::command]
pub fn reset_pins(s: State<Store>) -> R<()> {
    with(&s, |d| d.reset_pins())
}
#[tauri::command]
pub fn setting(s: State<Store>, key: String) -> R<Option<String>> {
    with(&s, |d| d.setting(&key))
}
#[tauri::command]
pub fn set_setting(s: State<Store>, key: String, value: String) -> R<()> {
    with(&s, |d| d.set_setting(&key, &value))
}
#[tauri::command]
pub fn tracker_series(s: State<Store>, tool: String) -> R<Vec<Series>> {
    with(&s, |d| d.series(&tool))
}
#[tauri::command]
pub fn add_series(s: State<Store>, tool: String, name: String) -> R<i64> {
    with(&s, |d| d.add_series(&tool, &name, now()))
}
#[tauri::command]
pub fn remove_series(s: State<Store>, id: i64) -> R<()> {
    with(&s, |d| d.remove_series(id))
}
#[tauri::command]
pub fn set_entry(s: State<Store>, series: i64, day: String, value: Option<f64>) -> R<()> {
    with(&s, |d| d.set_entry(series, &day, value))
}
#[tauri::command]
pub fn tracker_entries(s: State<Store>, tool: String, from_day: String) -> R<Vec<Entry>> {
    with(&s, |d| d.entries(&tool, &from_day))
}
#[tauri::command]
pub fn record_chain(s: State<Store>, steps: Vec<String>) -> R<Pipeline> {
    with(&s, |d| d.record_chain(&steps, now()))
}
#[tauri::command]
pub fn save_pipeline(s: State<Store>, id: i64, saved: bool) -> R<()> {
    with(&s, |d| d.save_pipeline(id, saved))
}
#[tauri::command]
pub fn pipelines(s: State<Store>) -> R<Vec<Pipeline>> {
    with(&s, |d| d.pipelines())
}
