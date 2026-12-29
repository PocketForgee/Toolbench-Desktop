//! Windows-only tools: folder picker, folder scan/sort/compare (engine::fsx), the screen eyedropper,
//! clipboard history and sticky-note windows. Compiled for desktop only; Android never registers these.

use engine::fsx::{self, Flags, Move};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[derive(Default)]
pub struct Desk {
    flags: Arc<Flags>,
    clip: Arc<Mutex<Clip>>,
}

#[derive(Default)]
struct Clip {
    on: bool,
    ignore_next: bool,
    items: Vec<String>,
}

const CLIP_MAX: usize = 200;
const CLIP_CHARS: usize = 100_000;

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[tauri::command]
pub async fn pick_folder(window: WebviewWindow) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        rfd::FileDialog::new()
            .set_parent(&window)
            .pick_folder()
            .map(|p| p.display().to_string())
    })
    .await
    .ok()
    .flatten()
}

/// Opens Explorer with the file selected.
#[tauri::command]
pub fn reveal(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err("That file isn't there any more.".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Explorer wants the quotes around the path only; `arg` would quote the whole switch when it has a space.
        std::process::Command::new("explorer")
            .raw_arg(format!("/select,\"{}\"", p.display()))
            .spawn()
            .map_err(err)?;
    }
    Ok(())
}

/// Opens the support page in the browser. The address is fixed, so the pages can't have another one opened.
#[tauri::command]
pub fn open_coffee() -> Result<(), String> {
    #[cfg(windows)]
    std::process::Command::new("explorer")
        .arg("https://buymeacoffee.com/pocketforgee")
        .spawn()
        .map_err(err)?;
    Ok(())
}

async fn blocking<T: Send + 'static>(
    desk: &Desk,
    f: impl FnOnce(&Flags) -> Result<T, engine::Error> + Send + 'static,
) -> Result<T, String> {
    let flags = desk.flags.clone();
    flags.reset();
    tauri::async_runtime::spawn_blocking(move || f(&flags))
        .await
        .map_err(err)?
        .map_err(err)
}

#[tauri::command]
pub async fn fs_scan(desk: State<'_, Desk>, root: String) -> Result<fsx::Scan, String> {
    blocking(&desk, move |f| fsx::scan(Path::new(&root), f)).await
}

#[tauri::command]
pub fn fs_progress(desk: State<'_, Desk>) -> u64 {
    desk.flags.seen.load(Ordering::Relaxed)
}

#[tauri::command]
pub fn fs_cancel(desk: State<'_, Desk>) {
    desk.flags.cancel.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub async fn fs_remove_empty(paths: Vec<String>) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || fsx::remove_empty(&paths))
        .await
        .map_err(err)?
        .map_err(err)
}

#[derive(Serialize)]
pub struct Plan {
    moves: Vec<Move>,
    from_exif: usize,
}

#[tauri::command]
pub async fn fs_plan(
    desk: State<'_, Desk>,
    root: String,
    by: String,
    deep: bool,
) -> Result<Plan, String> {
    blocking(&desk, move |f| {
        let root = Path::new(&root);
        if let Some(layout) = by.strip_prefix("photo:") {
            let (moves, from_exif) = fsx::plan_photos(root, deep, layout, f)?;
            Ok(Plan { moves, from_exif })
        } else {
            Ok(Plan {
                moves: fsx::plan_sort(root, &by)?,
                from_exif: 0,
            })
        }
    })
    .await
}

#[tauri::command]
pub async fn fs_apply(root: String, moves: Vec<Move>) -> Result<fsx::Moved, String> {
    tauri::async_runtime::spawn_blocking(move || fsx::apply(Path::new(&root), &moves))
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn fs_undo(
    root: String,
    done: Vec<Move>,
    made: Vec<String>,
) -> Result<fsx::Moved, String> {
    tauri::async_runtime::spawn_blocking(move || fsx::undo(Path::new(&root), &done, &made))
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn fs_compare(
    desk: State<'_, Desk>,
    a: String,
    b: String,
    content: bool,
) -> Result<fsx::Diff, String> {
    blocking(&desk, move |f| {
        fsx::compare(Path::new(&a), Path::new(&b), content, f)
    })
    .await
}

// ---------- eyedropper ----------

#[derive(Serialize)]
pub struct Pixel {
    x: i32,
    y: i32,
    rgb: [u8; 3],
    /// Ctrl or Esc held down right now, so the UI can keep or cancel without taking focus.
    ctrl: bool,
    esc: bool,
}

/// The colour under the mouse pointer, anywhere on screen.
#[tauri::command]
pub fn screen_pixel() -> Result<Pixel, String> {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::Foundation::POINT;
        use windows_sys::Win32::Graphics::Gdi::{GetDC, GetPixel, ReleaseDC};
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
            GetAsyncKeyState, VK_CONTROL, VK_ESCAPE,
        };
        use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;
        let mut pt = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut pt) == 0 {
            return Err("Couldn't find the mouse pointer.".into());
        }
        let dc = GetDC(std::ptr::null_mut());
        let c = GetPixel(dc, pt.x, pt.y);
        ReleaseDC(std::ptr::null_mut(), dc);
        if c == u32::MAX {
            return Err("That part of the screen can't be read.".into());
        }
        let down = |k: u16| (GetAsyncKeyState(i32::from(k)) as u16 & 0x8000) != 0;
        Ok(Pixel {
            x: pt.x,
            y: pt.y,
            rgb: [
                (c & 0xff) as u8,
                ((c >> 8) & 0xff) as u8,
                ((c >> 16) & 0xff) as u8,
            ],
            ctrl: down(VK_CONTROL),
            esc: down(VK_ESCAPE),
        })
    }
    #[cfg(not(windows))]
    Err("The eyedropper works on Windows only.".into())
}

// ---------- clipboard history ----------

#[cfg(windows)]
fn clip_text() -> Option<String> {
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
        RegisterClipboardFormatW,
    };
    use windows_sys::Win32::System::Memory::{GlobalLock, GlobalUnlock};
    const CF_UNICODETEXT: u32 = 13;
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    unsafe {
        // Password managers mark what they copy with these; such text is never recorded.
        for f in [
            "ExcludeClipboardContentFromMonitorProcessing",
            "Clipboard Viewer Ignore",
        ] {
            let id = RegisterClipboardFormatW(wide(f).as_ptr());
            if id != 0 && IsClipboardFormatAvailable(id) != 0 {
                return None;
            }
        }
        if IsClipboardFormatAvailable(CF_UNICODETEXT) == 0
            || OpenClipboard(std::ptr::null_mut()) == 0
        {
            return None;
        }
        let h = GetClipboardData(CF_UNICODETEXT);
        let mut out = None;
        if !h.is_null() {
            let p = GlobalLock(h) as *const u16;
            if !p.is_null() {
                let mut n = 0;
                while n < CLIP_CHARS && *p.add(n) != 0 {
                    n += 1;
                }
                out = Some(String::from_utf16_lossy(std::slice::from_raw_parts(p, n)));
                GlobalUnlock(h);
            }
        }
        CloseClipboard();
        out
    }
}

#[cfg(windows)]
fn watch(clip: Arc<Mutex<Clip>>) {
    use windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber;
    std::thread::spawn(move || {
        let mut last = unsafe { GetClipboardSequenceNumber() };
        loop {
            std::thread::sleep(std::time::Duration::from_millis(500));
            if !clip.lock().map(|c| c.on).unwrap_or(false) {
                return;
            }
            let n = unsafe { GetClipboardSequenceNumber() };
            if n == last {
                continue;
            }
            last = n;
            let text = clip_text();
            let Ok(mut c) = clip.lock() else { return };
            if std::mem::take(&mut c.ignore_next) {
                continue;
            }
            if let Some(t) = text.filter(|t| !t.trim().is_empty()) {
                c.items.retain(|x| x != &t);
                c.items.insert(0, t);
                c.items.truncate(CLIP_MAX);
            }
        }
    });
}

#[derive(Serialize)]
pub struct ClipState {
    on: bool,
    items: Vec<String>,
}

/// Turns recording on or off (`on` = None only reads). History lives in memory until the app closes.
#[tauri::command]
pub fn clip_state(desk: State<'_, Desk>, on: Option<bool>) -> Result<ClipState, String> {
    let mut c = desk.clip.lock().map_err(err)?;
    if let Some(on) = on {
        if on && !c.on {
            #[cfg(not(windows))]
            return Err("Clipboard history works on Windows only.".into());
            #[cfg(windows)]
            {
                c.on = true;
                watch(desk.clip.clone());
            }
        }
        c.on = on;
    }
    Ok(ClipState {
        on: c.on,
        items: c.items.clone(),
    })
}

#[tauri::command]
pub fn clip_remove(desk: State<'_, Desk>, index: Option<usize>) -> Result<(), String> {
    let mut c = desk.clip.lock().map_err(err)?;
    match index {
        Some(i) if i < c.items.len() => {
            c.items.remove(i);
        }
        Some(_) => {}
        None => c.items.clear(),
    }
    Ok(())
}

/// The app is about to copy a secret (the vault does this): the next clipboard change isn't recorded.
#[tauri::command]
pub fn clip_ignore(desk: State<'_, Desk>) -> Result<(), String> {
    desk.clip.lock().map_err(err)?.ignore_next = true;
    Ok(())
}

// ---------- sticky notes ----------

/// A small always-on-top window for one note. The page reads `__STICKY__` and shows only that note.
#[tauri::command]
pub fn sticky_open(app: AppHandle, id: i64, title: String) -> Result<(), String> {
    let label = format!("sticky-{id}");
    if let Some(w) = app.get_webview_window(&label) {
        return w.set_focus().map_err(err);
    }
    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .title(if title.trim().is_empty() {
            "Note".to_string()
        } else {
            title
        })
        .inner_size(300.0, 300.0)
        .min_inner_size(200.0, 160.0)
        .always_on_top(true)
        .skip_taskbar(false)
        .initialization_script(format!("window.__STICKY__ = {id};"))
        .build()
        .map(|_| ())
        .map_err(err)
}

#[tauri::command]
pub fn sticky_close(app: AppHandle, id: i64) {
    if let Some(w) = app.get_webview_window(&format!("sticky-{id}")) {
        let _ = w.close();
    }
}
