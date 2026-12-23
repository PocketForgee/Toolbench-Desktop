//! The windows themselves: where the main one was left, their colour before the page draws, the taskbar's progress,
//! page zoom, and files or pictures pasted into them. Compiled for desktop only.

use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::window::{Color, ProgressBarState, ProgressBarStatus};
use tauri::{
    AppHandle, Manager, Runtime, Theme, UserAttentionType, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_toolkit::desktop::{self as files, Picked};
use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetWindowPlacement, SW_SHOWMAXIMIZED, SW_SHOWMINIMIZED, SW_SHOWNORMAL, SetWindowPlacement,
    WINDOWPLACEMENT, WPF_RESTORETOMAXIMIZED,
};

use crate::jobs::{body_bytes, cache};
use crate::shell::{set_setting, setting};

const PLACE: &str = "window";

/// "3 100 80 1400 900": how it shows (1 normal, 3 maximised), then the edges it goes back to.
fn read_place(s: &str) -> Option<WINDOWPLACEMENT> {
    let n: Vec<i32> = s.split(' ').map_while(|x| x.parse().ok()).collect();
    let [show, left, top, right, bottom] = n[..] else {
        return None;
    };
    if right.checked_sub(left)? < 200 || bottom.checked_sub(top)? < 200 {
        return None;
    }
    Some(WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        flags: 0,
        showCmd: if show == SW_SHOWMAXIMIZED {
            SW_SHOWMAXIMIZED
        } else {
            SW_SHOWNORMAL
        } as u32,
        ptMinPosition: POINT { x: -1, y: -1 },
        ptMaxPosition: POINT { x: -1, y: -1 },
        rcNormalPosition: RECT {
            left,
            top,
            right,
            bottom,
        },
    })
}

/// Notes where the main window is, for the next time.
pub fn remember(app: &AppHandle) {
    let Some(Ok(h)) = app.get_webview_window("main").map(|w| w.hwnd()) else {
        return;
    };
    let mut p = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        ..Default::default()
    };
    // SAFETY: a live window of ours, and a struct that says its own size.
    if unsafe { GetWindowPlacement(h.0 as HWND, &mut p) } == 0 {
        return;
    }
    let max = p.showCmd == SW_SHOWMAXIMIZED as u32
        || (p.showCmd == SW_SHOWMINIMIZED as u32 && p.flags & WPF_RESTORETOMAXIMIZED != 0);
    let r = p.rcNormalPosition;
    let show = if max { SW_SHOWMAXIMIZED } else { SW_SHOWNORMAL };
    let _ = set_setting(
        app,
        PLACE,
        &format!("{show} {} {} {} {}", r.left, r.top, r.right, r.bottom),
    );
}

/// Puts a new window where it was left. Windows itself moves it back into view when that screen is gone.
pub fn restore(app: &AppHandle, w: &WebviewWindow) {
    let Some(p) = setting(app, PLACE).as_deref().and_then(read_place) else {
        return;
    };
    if let Ok(h) = w.hwnd() {
        // SAFETY: a live window of ours, and a complete struct.
        // Twice: moving to a screen of another scale makes Windows resize it, and by the second call it is there.
        unsafe {
            SetWindowPlacement(h.0 as HWND, &p);
            SetWindowPlacement(h.0 as HWND, &p);
        }
    }
}

/// Builds a window without the white flash: hidden until it has the theme's paper colour, and the page starts in the
/// right theme instead of changing to it once the settings are read. The caller shows it.
pub fn build<R: Runtime>(
    theme: Option<String>,
    b: WebviewWindowBuilder<'_, R, impl Manager<R>>,
) -> tauri::Result<WebviewWindow<R>> {
    let theme = match theme.as_deref() {
        Some("dark") => "dark",
        Some("system") => "system",
        _ => "light",
    };
    let w = b
        .visible(false)
        .initialization_script(format!(
            "new MutationObserver((_, o) => {{
               const h = document.documentElement;
               if (!h) return;
               o.disconnect();
               const night = matchMedia('(prefers-color-scheme: dark)').matches;
               h.dataset.theme = '{theme}' === 'system' ? (night ? 'dark' : 'light') : '{theme}';
             }}).observe(document, {{ childList: true }});"
        ))
        .build()?;
    let night = theme == "dark" || (theme == "system" && matches!(w.theme(), Ok(Theme::Dark)));
    // --paper in src/design/tokens.css.
    let _ = w.set_background_color(Some(if night {
        Color(0x1b, 0x1a, 0x1d, 255)
    } else {
        Color(0xf6, 0xf4, 0xec, 255)
    }));
    Ok(w)
}

/// The windows that would lose work when closed.
static HELD: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

/// The page has work running or something unsaved, or no longer.
#[tauri::command]
pub fn hold(window: WebviewWindow, on: bool) {
    let mut held = HELD.lock().unwrap();
    if on {
        held.insert(window.label().into());
    } else {
        held.remove(window.label());
    }
}

/// True once per warning: closing again closes, so a page that no longer answers can't keep the window open.
pub fn release(label: &str) -> bool {
    HELD.lock().unwrap().remove(label)
}

/// A window that would lose work if the app quit, the main one first.
pub fn held() -> Option<String> {
    let held = HELD.lock().unwrap();
    held.get("main").or_else(|| held.first()).cloned()
}

/// Progress on the taskbar button, 0 to 100; none when the work ends, and the button flashes if the user is elsewhere.
#[tauri::command]
pub fn taskbar(window: WebviewWindow, progress: Option<u64>) {
    let _ = window.set_progress_bar(ProgressBarState {
        status: Some(if progress.is_some() {
            ProgressBarStatus::Normal
        } else {
            ProgressBarStatus::None
        }),
        progress: progress.map(|p| p.min(100)),
    });
    if progress.is_none() && !window.is_focused().unwrap_or(true) {
        let _ = window.request_user_attention(Some(UserAttentionType::Informational));
    }
}

#[tauri::command]
pub fn zoom(window: WebviewWindow, to: f64) -> Result<(), String> {
    window
        .set_zoom(to.clamp(0.5, 2.0))
        .map_err(|e| e.to_string())
}

/// Files and folders that came together: copied in Explorer, or dropped.
#[derive(Serialize)]
pub struct Arrived {
    files: Vec<Picked>,
    folders: Vec<String>,
}

/// The folders among some paths, as the folder tools take them.
pub fn folders(paths: &[PathBuf]) -> Vec<String> {
    paths
        .iter()
        .filter(|p| p.is_dir())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/// What was copied in Explorer, when the user pastes. The page calls it only then.
#[tauri::command]
pub fn paste_files() -> Arrived {
    let paths = copied();
    Arrived {
        folders: folders(&paths),
        files: files::grant(&paths),
    }
}

fn copied() -> Vec<PathBuf> {
    use std::os::windows::ffi::OsStringExt;
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, OpenClipboard,
    };
    use windows_sys::Win32::UI::Shell::DragQueryFileW;
    const CF_HDROP: u32 = 15;
    let mut out = Vec::new();
    // SAFETY: the clipboard is open for as long as its handle is used, and each name goes into a buffer of its size.
    unsafe {
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return out;
        }
        let h = GetClipboardData(CF_HDROP);
        if !h.is_null() {
            for i in 0..DragQueryFileW(h, u32::MAX, std::ptr::null_mut(), 0) {
                let n = DragQueryFileW(h, i, std::ptr::null_mut(), 0);
                let mut buf = vec![0u16; n as usize + 1];
                DragQueryFileW(h, i, buf.as_mut_ptr(), n + 1);
                out.push(std::ffi::OsString::from_wide(&buf[..n as usize]).into());
            }
        }
        CloseClipboard();
    }
    out
}

/// A picture pasted from another program (a screenshot), as a PNG file the tools can open.
#[tauri::command]
pub fn paste_picture(
    app: AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<Vec<Picked>, String> {
    let dir = cache(&app)?.join("pasted");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let p = files::reserve(&dir, "Pasted picture.png").map_err(|e| e.to_string())?;
    std::fs::write(&p, &*body_bytes(request.body())?).map_err(|e| e.to_string())?;
    Ok(files::grant(&[p]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_goes_back_to_its_place_and_nonsense_is_ignored() {
        let p = read_place("3 -1200 40 200 900").unwrap();
        assert_eq!(p.showCmd, SW_SHOWMAXIMIZED as u32);
        assert_eq!(
            (p.rcNormalPosition.left, p.rcNormalPosition.bottom),
            (-1200, 900)
        );
        // Left minimised: it opens normally.
        assert_eq!(
            read_place("2 0 0 800 600").unwrap().showCmd,
            SW_SHOWNORMAL as u32
        );
        for bad in [
            "",
            "1 0 0 800",
            "1 0 0 20 20",
            "1 a b c d",
            "1 2147483647 0 -2147483648 600",
        ] {
            assert!(read_place(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn only_folders_are_listed_as_folders() {
        let d = std::env::temp_dir();
        let gone = d.join("toolbench-not-here");
        assert_eq!(folders(&[d.clone(), gone]), [d.to_string_lossy()]);
    }
}
