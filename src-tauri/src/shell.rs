//! The desktop app around the window: one running copy, files it is opened with or that are dropped on it, the
//! tray icon, the global hotkey and updates. Compiled for desktop only.

use std::path::PathBuf;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, DragDropEvent, Emitter, Manager, WebviewWindow, WebviewWindowBuilder, Window,
    WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_toolkit::desktop::{self as files, Picked};
use tauri_plugin_updater::UpdaterExt;

use crate::store::Store;
use crate::{quick, window};

const DEFAULT_HOTKEY: &str = "Ctrl+Alt+T";

pub fn setting(app: &AppHandle, key: &str) -> Option<String> {
    app.state::<Store>().0.lock().ok()?.setting(key).ok()?
}

pub fn set_setting(app: &AppHandle, key: &str, value: &str) -> Result<(), String> {
    let store = app.state::<Store>();
    let db = store.0.lock().map_err(|_| "The data store is busy.")?;
    db.set_setting(key, value).map_err(|e| e.to_string())
}

/// The main window, in front. It is made again when it was closed while a sticky note kept the app running.
pub fn show(app: &AppHandle) -> Option<WebviewWindow> {
    let w = match app.get_webview_window("main") {
        Some(w) => w,
        None => {
            let w = WebviewWindowBuilder::from_config(app, app.config().app.windows.first()?)
                .and_then(|b| window::build(setting(app, "theme"), b))
                .ok()?;
            window::restore(app, &w);
            w
        }
    };
    let _ = w.show();
    let _ = w.unminimize();
    let _ = w.set_focus();
    Some(w)
}

fn palette(app: &AppHandle) {
    show(app);
    let _ = app.emit_to("main", "palette", ());
}

/// The files among a command line's arguments; anything that isn't an existing file is ignored.
fn from_args(args: impl Iterator<Item = String>, cwd: &str) -> Vec<Picked> {
    let paths: Vec<PathBuf> = args
        .skip(1)
        .map(|a| PathBuf::from(cwd).join(a))
        .filter(|p| p.is_file())
        .collect();
    files::grant(&paths)
}

/// A second launch: its files open in this copy.
pub fn second(app: &AppHandle, args: Vec<String>, cwd: String) {
    if let Some(job) = quick::from_args(&args) {
        return quick::start(app, job);
    }
    let picked = from_args(args.into_iter(), &cwd);
    let running = app.get_webview_window("main").is_some();
    if !picked.is_empty() {
        if running {
            let _ = app.emit_to("main", "opened", &picked);
        } else {
            files::wait(picked);
        }
    }
    show(app);
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    if let Ok(dir) = app.path().app_data_dir() {
        files::remember_in(dir.join("recent-files.json"));
    }
    files::set_place(place_of(setting(app, "saveTo").as_deref().unwrap_or("")));
    let args: Vec<String> = std::env::args_os()
        .map(|a| a.to_string_lossy().into_owned())
        .collect();
    match quick::from_args(&args) {
        Some(job) => quick::start(app, job),
        None => {
            let cwd = std::env::current_dir().unwrap_or_default();
            files::wait(from_args(args.into_iter(), &cwd.to_string_lossy()));
            show(app);
        }
    }

    let open = MenuItem::with_id(app, "open", "Open Toolbench", true, None::<&str>)?;
    let find = MenuItem::with_id(app, "find", "Find a tool", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Toolbench")
        .menu(&Menu::with_items(app, &[&open, &find, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "open" => {
                show(app);
            }
            "find" => palette(app),
            "quit" => ask_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = e
            {
                show(tray.app_handle());
            }
        });
    if let Some(i) = app.default_window_icon() {
        tray = tray.icon(i.clone());
    }
    tray.build(app)?;

    // Another program may own the keys; Settings then shows the hotkey as off.
    let keys = setting(app, "hotkey").unwrap_or_else(|| DEFAULT_HOTKEY.into());
    let _ = register(app, &keys);
    Ok(())
}

/// Quit in the tray. A window that would lose work comes forward instead, and the main one asks; a second Quit quits.
fn ask_quit(app: &AppHandle) {
    let Some(label) = window::held() else {
        return quit_app(app.clone());
    };
    window::release(&label);
    if label == "main" {
        show(app);
        let _ = app.emit_to("main", "closing", true);
    } else if let Some(w) = app.get_webview_window(&label) {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    window::remember(&app);
    app.exit(0);
}

pub fn window_event(w: &Window, e: &WindowEvent) {
    let main = w.label() == "main";
    if !main && !w.label().starts_with("quick-") {
        return;
    }
    match e {
        WindowEvent::CloseRequested { api, .. } if main => {
            window::remember(w.app_handle());
            if setting(w.app_handle(), "closeToTray").as_deref() == Some("1") {
                api.prevent_close();
                let _ = w.hide();
            } else if window::release("main") {
                // The page asks whether to stop the work or lose what isn't saved.
                api.prevent_close();
                let _ = w.emit_to("main", "closing", false);
            }
        }
        WindowEvent::Destroyed => {
            window::release(w.label());
            w.state::<crate::jobs::Jobs>().stop(w.label());
        }
        WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
            let folders = window::folders(paths);
            if main && !folders.is_empty() {
                let _ = w.emit_to("main", "folders", folders);
            }
            let _ = w.emit_to(w.label(), "files", files::grant(paths));
        }
        _ => {}
    }
}

fn register(app: &AppHandle, keys: &str) -> Result<(), String> {
    let g = app.global_shortcut();
    g.unregister_all().map_err(|e| e.to_string())?;
    if keys.is_empty() {
        return Ok(());
    }
    g.on_shortcut(keys, |app, _, e| {
        if e.state() == ShortcutState::Pressed {
            palette(app);
        }
    })
    .map_err(|_| format!("Another program already uses {keys}. Pick different keys."))
}

/// Where the page drew its three window buttons, in the window's own pixels (src/titlebar.rs); none in full screen.
#[tauri::command]
pub fn caption_buttons(window: WebviewWindow, rect: Option<[i32; 4]>) -> Result<(), String> {
    #[cfg(windows)]
    {
        let page = window.clone();
        window
            .run_on_main_thread(move || crate::titlebar::place(page, rect))
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    let _ = (window, rect);
    Ok(())
}

#[derive(Serialize)]
pub struct Prefs {
    /// The keys in use now; empty when off or taken by another program.
    hotkey: String,
    close_to_tray: bool,
    /// Empty for Downloads, "beside" for next to the original, or a folder.
    save_to: String,
    /// Whether this build knows where to look for updates.
    updates: bool,
}

#[tauri::command]
pub fn pc_prefs(app: AppHandle) -> Prefs {
    let keys = setting(&app, "hotkey").unwrap_or_else(|| DEFAULT_HOTKEY.into());
    let on = !keys.is_empty() && app.global_shortcut().is_registered(keys.as_str());
    Prefs {
        hotkey: if on { keys } else { String::new() },
        close_to_tray: setting(&app, "closeToTray").as_deref() == Some("1"),
        save_to: setting(&app, "saveTo").unwrap_or_default(),
        updates: app
            .config()
            .plugins
            .0
            .get("updater")
            .and_then(|u| u["endpoints"].as_array())
            .is_some_and(|e| !e.is_empty()),
    }
}

/// Switches the global hotkey; empty turns it off. The old keys come back when the new ones are taken.
#[tauri::command]
pub fn set_hotkey(app: AppHandle, keys: String) -> Result<(), String> {
    if let Err(e) = register(&app, &keys) {
        let old = setting(&app, "hotkey").unwrap_or_else(|| DEFAULT_HOTKEY.into());
        let _ = register(&app, &old);
        return Err(e);
    }
    set_setting(&app, "hotkey", &keys)
}

fn place_of(s: &str) -> files::Place {
    match s {
        "" => files::Place::Downloads,
        "beside" => files::Place::Beside,
        dir => files::Place::Folder(dir.into()),
    }
}

/// Where Save puts files: "" for Downloads, "beside" for next to the original, "pick" to choose a folder. Returns what
/// is set now, or nothing when the user backs out.
#[tauri::command]
pub async fn save_place(
    app: AppHandle,
    window: WebviewWindow,
    to: String,
) -> Result<Option<String>, String> {
    let to = match to.as_str() {
        "" | "beside" => to,
        "pick" => match crate::desktop::pick_folder(window).await {
            Some(d) => d,
            None => return Ok(None),
        },
        _ => return Err("Choose the folder again.".into()),
    };
    set_setting(&app, "saveTo", &to)?;
    files::set_place(place_of(&to));
    Ok(Some(to))
}

#[derive(Serialize)]
pub struct Update {
    version: String,
    notes: Option<String>,
}

const NO_UPDATES: &str =
    "Couldn't check for updates. Check your internet connection and try again.";

/// Asks the update server, only when the user taps the button in Settings.
#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<Update>, String> {
    let u = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|_| NO_UPDATES)?;
    Ok(u.map(|u| Update {
        version: u.version.clone(),
        notes: u.body.clone(),
    }))
}

/// Downloads the update, checks its signature and runs its installer, which closes this copy.
#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<(), String> {
    let u = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|_| NO_UPDATES)?
        .ok_or("You already have the latest version.")?;
    u.download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| format!("The update couldn't be installed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::from_args;

    #[test]
    fn only_existing_files_open_from_the_command_line() {
        let d = std::env::temp_dir().join(format!("toolbench-args-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("a.pdf"), "x").unwrap();
        let args = ["toolbench.exe", "a.pdf", "--flag", "gone.pdf"];
        let got = from_args(args.into_iter().map(String::from), &d.to_string_lossy());
        assert_eq!(
            got.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(),
            ["a.pdf"]
        );
        std::fs::remove_dir_all(&d).unwrap();
    }
}
