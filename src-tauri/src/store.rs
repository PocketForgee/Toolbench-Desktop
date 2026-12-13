//! Typed commands over the engine's SQLite store (crates/engine/src/db.rs).

use engine::db::{Db, Doc, DocMeta, Dump, Entry, Pipeline, Rec, Recent, Series};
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

// ---------- studio documents and log records ----------
#[tauri::command]
pub fn doc_list(s: State<Store>, tool: Option<String>) -> R<Vec<DocMeta>> {
    with(&s, |d| d.doc_list(tool.as_deref()))
}
#[tauri::command]
pub fn doc_get(s: State<Store>, id: String) -> R<Option<Doc>> {
    with(&s, |d| d.doc_get(&id))
}
#[tauri::command]
pub fn doc_put(
    s: State<Store>,
    id: String,
    tool: String,
    title: String,
    body: String,
    schema: i64,
) -> R<i64> {
    with(&s, |d| d.doc_put(&id, &tool, &title, &body, schema, now()))
}
#[tauri::command]
pub fn doc_delete(s: State<Store>, id: String) -> R<()> {
    with(&s, |d| d.doc_delete(&id))
}
#[tauri::command]
pub fn rec_list(s: State<Store>, tool: String, from: i64, to: i64) -> R<Vec<Rec>> {
    with(&s, |d| d.rec_list(&tool, from, to))
}
#[tauri::command]
pub fn rec_put(s: State<Store>, tool: String, id: Option<i64>, at: i64, data: String) -> R<i64> {
    with(&s, |d| d.rec_put(&tool, id, at, &data))
}
#[tauri::command]
pub fn rec_delete(s: State<Store>, id: i64) -> R<()> {
    with(&s, |d| d.rec_delete(id))
}

// ---------- backup ----------
/// Everything in the store, encrypted with the password (the Encrypt File format), as a file in the cache to save.
#[tauri::command]
pub async fn backup_make(
    app: tauri::AppHandle,
    s: State<'_, Store>,
    password: String,
) -> R<crate::jobs::OutFile> {
    let json =
        with(&s, |d| d.dump()).and_then(|d| serde_json::to_vec(&d).map_err(|e| e.to_string()))?;
    let dir = crate::jobs::cache(&app)?
        .join("made")
        .join(format!("backup-{}", now()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let day = chrono_day(now());
    let name = format!("ToolKit-backup-{day}{}", engine::files::EXT);
    let path = dir.join(&name);
    let out = std::fs::File::create(&path).map_err(|e| e.to_string())?;
    let stop = std::sync::atomic::AtomicBool::new(false);
    let r = tauri::async_runtime::spawn_blocking(move || {
        engine::files::encrypt(
            std::io::Cursor::new(&json),
            json.len() as u64,
            std::io::BufWriter::new(out),
            &password,
            &stop,
            |_| {},
        )
    })
    .await
    .map_err(|e| e.to_string())?;
    if let Err(e) = r {
        let _ = std::fs::remove_file(&path);
        return Err(e.to_string());
    }
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    Ok(crate::jobs::OutFile {
        index: 0,
        path: path.to_string_lossy().into_owned(),
        name,
        size,
        mime: "application/octet-stream".into(),
    })
}

/// Replaces all app data with a backup file. A wrong password or a damaged file changes nothing.
#[tauri::command]
pub async fn backup_restore(
    app: tauri::AppHandle,
    s: State<'_, Store>,
    src: crate::jobs::Src,
    password: String,
) -> R<usize> {
    let cache = crate::jobs::cache(&app)?;
    let f = crate::jobs::open(&src, &cache).map_err(|e| e.to_string())?;
    let size = f.metadata().map_err(|e| e.to_string())?.len();
    if size > 512 << 20 {
        return Err("That file is too big to be a Tool Kit backup.".into());
    }
    let stop = std::sync::atomic::AtomicBool::new(false);
    let plain = tauri::async_runtime::spawn_blocking(move || {
        let mut out = Vec::new();
        engine::files::decrypt(
            std::io::BufReader::new(f),
            size,
            &mut out,
            &password,
            &stop,
            |_| {},
        )
        .map(|_| out)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;
    let dump: Dump = serde_json::from_slice(&plain)
        .map_err(|_| "This file isn't a Tool Kit backup.".to_string())?;
    if dump.version != 1 {
        return Err(
            "This backup was made by a newer version of the app. Update the app first.".into(),
        );
    }
    let n = dump.docs.len() + dump.records.len() + dump.entries.len();
    let mut db =
        s.0.lock()
            .map_err(|_| "The data store is busy. Try again.".to_string())?;
    db.restore(&dump).map_err(|e| e.to_string())?;
    Ok(n)
}

/// "2026-12-14" for a time in ms (UTC; only used in a file name).
fn chrono_day(ms: i64) -> String {
    let days = ms.div_euclid(86_400_000);
    // Civil from days (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

#[cfg(test)]
mod tests {
    #[test]
    fn day_names() {
        assert_eq!(super::chrono_day(0), "1970-01-01");
        assert_eq!(super::chrono_day(1_765_670_400_000), "2025-12-14");
        assert_eq!(super::chrono_day(951_782_400_000), "2000-02-29");
    }
}
