//! Password Vault commands. The derived key stays here in Rust (zeroed when the vault locks); the web view gets
//! the entries only while unlocked and never the key. The vault locks itself after 5 minutes without a call, and
//! wrong passwords are slowed down after the third try.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use engine::vault::{self, Open};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

const IDLE: Duration = Duration::from_secs(5 * 60);

#[derive(Default)]
pub struct Vault {
    open: Mutex<Option<(Open, Instant)>>,
    fails: Mutex<u32>,
}

type R<T> = Result<T, String>;

fn path(app: &AppHandle) -> R<PathBuf> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d.join("vault.utkvault"))
}

/// Runs `f` on the open vault, locking it first if it has sat idle too long.
fn with<T>(s: &State<Vault>, f: impl FnOnce(&mut Open) -> Result<T, engine::Error>) -> R<T> {
    let mut g = s
        .open
        .lock()
        .map_err(|_| "The vault is busy. Try again.".to_string())?;
    if g.as_ref().is_some_and(|(_, t)| t.elapsed() > IDLE) {
        *g = None;
    }
    let (v, t) = g.as_mut().ok_or("The vault is locked.")?;
    *t = Instant::now();
    f(v).map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub struct Status {
    exists: bool,
    unlocked: bool,
}

#[tauri::command]
pub fn vault_status(app: AppHandle, s: State<Vault>) -> R<Status> {
    let unlocked = s
        .open
        .lock()
        .map(|g| g.as_ref().is_some_and(|(_, t)| t.elapsed() <= IDLE))
        .unwrap_or(false);
    Ok(Status {
        exists: vault::exists(&path(&app)?),
        unlocked,
    })
}

#[tauri::command]
pub async fn vault_create(app: AppHandle, s: State<'_, Vault>, password: String) -> R<()> {
    let p = path(&app)?;
    let v = tauri::async_runtime::spawn_blocking(move || vault::create(&p, &password))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;
    *s.open.lock().map_err(|e| e.to_string())? = Some((v, Instant::now()));
    Ok(())
}

/// The entries as JSON. Each wrong password after the third waits longer, up to 30 s.
#[tauri::command]
pub async fn vault_unlock(app: AppHandle, s: State<'_, Vault>, password: String) -> R<String> {
    let fails = *s.fails.lock().map_err(|e| e.to_string())?;
    if fails >= 3 {
        pause(Duration::from_secs(u64::from((fails - 2) * 2).min(30))).await;
    }
    let p = path(&app)?;
    let r = tauri::async_runtime::spawn_blocking(move || vault::unlock(&p, &password))
        .await
        .map_err(|e| e.to_string())?;
    match r {
        Ok((v, json)) => {
            *s.fails.lock().map_err(|e| e.to_string())? = 0;
            *s.open.lock().map_err(|e| e.to_string())? = Some((v, Instant::now()));
            Ok(json.to_string())
        }
        Err(e) => {
            *s.fails.lock().map_err(|e| e.to_string())? += 1;
            Err(e.to_string())
        }
    }
}

async fn pause(d: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(d)).await;
}

#[tauri::command]
pub fn vault_save(s: State<Vault>, json: String) -> R<()> {
    with(&s, |v| v.save(&json))
}

#[tauri::command]
pub fn vault_lock(s: State<Vault>) -> R<()> {
    *s.open.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

#[tauri::command]
pub async fn vault_change(s: State<'_, Vault>, json: String, password: String) -> R<()> {
    // Argon2 takes a moment; it runs while the vault is held, which is fine for a rare action.
    with(&s, |v| v.change(&json, &password))
}

/// A copy of the encrypted vault file, to save somewhere safe. It opens only with the master password.
#[tauri::command]
pub fn vault_export(app: AppHandle, s: State<Vault>) -> R<crate::jobs::OutFile> {
    let bytes = with(&s, |v| v.sealed())?;
    let ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let dir = crate::jobs::cache(&app)?
        .join("made")
        .join(format!("vault-{ms}"));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = "ToolKit-vault.utkvault".to_string();
    let p = dir.join(&name);
    std::fs::write(&p, &bytes).map_err(|e| e.to_string())?;
    Ok(crate::jobs::OutFile {
        index: 0,
        path: p.to_string_lossy().into_owned(),
        name,
        size: bytes.len() as u64,
        mime: "application/octet-stream".into(),
    })
}
