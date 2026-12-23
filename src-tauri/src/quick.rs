//! What a choice in File Explorer's right-click menu does (crates/explorer-menu starts the app with it): a small
//! window that runs the one tool and saves beside the original, or the tool opened in the main window.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_toolkit::desktop::{self as files, Picked};

use crate::jobs::{Src, cache, open as open_src};

/// A tool and the files to give it. Without a tool, the small window lists the ones that fit.
#[derive(Debug, Clone, Serialize)]
pub struct Job {
    tool: Option<String>,
    files: Vec<Picked>,
    /// For the tools that work on a whole folder.
    #[serde(skip_serializing_if = "Option::is_none")]
    folder: Option<String>,
    #[serde(skip)]
    app: bool,
}

/// The menu's request, if the command line carries one. It is read once: the file is removed.
pub fn from_args(args: &[String]) -> Option<Job> {
    if let Some(at) = args.iter().position(|a| a == "--folder") {
        return folder_job(args.get(at + 1)?, args.get(at + 2)?);
    }
    let at = args.iter().position(|a| a == "--menu")?;
    let p = PathBuf::from(args.get(at + 1)?);
    let name = p.file_name()?.to_str()?;
    if !(name.starts_with("toolbench-menu-") && name.ends_with(".txt")) {
        return None;
    }
    let text = std::fs::read_to_string(&p).ok()?;
    let _ = std::fs::remove_file(&p);
    parse(&text)
}

/// A tool's id as the catalog writes them.
fn is_id(id: &str) -> bool {
    let known = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
    !id.is_empty() && id.chars().all(known)
}

/// A folder's right-click menu (src-tauri/windows/hooks.nsh): --folder <tool> "<path>".
fn folder_job(id: &str, path: &str) -> Option<Job> {
    // Explorer writes a drive as "D:\", where the backslash takes the closing quote along.
    let path = match path.strip_suffix('"') {
        Some(p) => format!("{p}\\"),
        None => path.to_string(),
    };
    (is_id(id) && Path::new(&path).is_dir()).then(|| Job {
        tool: Some(id.to_string()),
        files: vec![],
        folder: Some(path),
        app: true,
    })
}

fn parse(text: &str) -> Option<Job> {
    let mut lines = text.lines();
    let (at, id) = lines.next()?.split_once('\t')?;
    if !is_id(id) {
        return None;
    }
    let paths: Vec<PathBuf> = lines.map(PathBuf::from).filter(|p| p.is_file()).collect();
    Some(Job {
        tool: (id != "-").then(|| id.to_string()),
        files: files::grant(&paths),
        folder: None,
        app: at == "app",
    })
}

/// Tools waiting for the main window's page to take them.
static WAITING: Mutex<Option<Job>> = Mutex::new(None);

/// Runs a request. On its own thread: Windows can't make a web view inside the message that asked for it.
pub fn start(app: &AppHandle, job: Job) {
    let app = app.clone();
    std::thread::spawn(move || {
        if job.app {
            in_main(&app, job);
        } else {
            window(&app, &job);
        }
    });
}

fn in_main(app: &AppHandle, job: Job) {
    *WAITING.lock().unwrap_or_else(|e| e.into_inner()) = Some(job);
    crate::shell::show(app);
    let _ = app.emit_to("main", "tool", ());
}

/// The page asks when it starts and on every "tool" event, so a request that comes while it loads isn't lost.
#[tauri::command]
pub fn take_tool() -> Option<Job> {
    WAITING.lock().unwrap_or_else(|e| e.into_inner()).take()
}

fn window(app: &AppHandle, job: &Job) {
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let label = format!("quick-{}", SEQ.fetch_add(1, Ordering::Relaxed));
    let Ok(json) = serde_json::to_string(job) else {
        return;
    };
    let b = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("Toolbench")
        .inner_size(500.0, 620.0)
        .min_inner_size(380.0, 320.0)
        .center()
        .prevent_overflow()
        .initialization_script(format!("window.__QUICK__ = {json};"));
    if let Ok(w) = crate::window::build(crate::shell::setting(app, "theme"), b) {
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// From the small window to the full app, with the files it has.
#[tauri::command]
pub fn open_in_app(app: AppHandle, tool: String, uris: Vec<String>) -> Result<(), String> {
    let paths = uris
        .iter()
        .map(|u| files::allowed(u, false))
        .collect::<Result<Vec<_>, _>>()?;
    let job = Job {
        tool: Some(tool),
        files: files::grant(&paths),
        folder: None,
        app: true,
    };
    start(&app, job);
    Ok(())
}

#[tauri::command]
pub async fn pick_save_folder(window: WebviewWindow) -> Option<String> {
    let dir = crate::desktop::pick_folder(window).await?;
    files::choose(PathBuf::from(&dir));
    Some(dir)
}

#[derive(Deserialize)]
pub struct Out {
    /// In the app cache.
    path: String,
    name: String,
}

/// Saves finished files next to `beside` (a file the user gave), or in a folder they chose. Nothing is overwritten,
/// and when one file can't be saved none are left behind. Returns where they went.
#[tauri::command]
pub async fn save_beside(
    app: AppHandle,
    beside: String,
    outs: Vec<Out>,
    folder: Option<String>,
    dir: Option<String>,
) -> Result<Vec<String>, String> {
    let cache = cache(&app)?;
    let base = match dir {
        Some(d) => files::chosen(&d)?,
        None => files::allowed(&beside, false)?
            .parent()
            .ok_or("That file has no folder.")?
            .to_path_buf(),
    };
    tauri::async_runtime::spawn_blocking(move || save(&cache, &base, &outs, folder.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

fn save(
    cache: &Path,
    base: &Path,
    outs: &[Out],
    folder: Option<&str>,
) -> Result<Vec<String>, String> {
    let mut made: Vec<PathBuf> = Vec::new();
    let mut own = None;
    let mut run = || -> std::io::Result<()> {
        let root = match folder {
            Some(f) => own.insert(new_folder(base, &files::clean(f))?).clone(),
            None => base.to_path_buf(),
        };
        for o in outs {
            let mut dir = root.clone();
            let mut parts: Vec<&str> = o
                .name
                .split(['/', '\\'])
                .filter(|p| !matches!(*p, "" | "." | ".."))
                .collect();
            let name = files::clean(parts.pop().unwrap_or("file"));
            // Folders inside an archive are kept only within the archive's own folder.
            if folder.is_some() {
                dir.extend(parts.into_iter().map(files::clean));
                std::fs::create_dir_all(&dir)?;
            }
            let src = Src {
                name: String::new(),
                fd: None,
                path: Some(o.path.clone()),
            };
            let mut from = open_src(&src, cache).map_err(std::io::Error::other)?;
            let to = files::reserve(&dir, &name)?;
            made.push(to.clone());
            let mut f = std::fs::File::create(&to)?;
            std::io::copy(&mut from, &mut f)?;
            f.sync_all()?;
        }
        Ok(())
    };
    let done = run();
    match done {
        Ok(()) => Ok(made
            .iter()
            .map(|p| p.to_string_lossy().into_owned())
            .collect()),
        Err(e) => {
            for p in &made {
                let _ = std::fs::remove_file(p);
            }
            // Made by this call, so everything in it is ours.
            if let Some(d) = &own {
                let _ = std::fs::remove_dir_all(d);
            }
            Err(match e.kind() {
                std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::ReadOnlyFilesystem => {
                    format!("Windows doesn't allow saving in {}.", base.display())
                }
                std::io::ErrorKind::StorageFull => "The disk is full.".into(),
                _ => format!("Couldn't save in {}: {e}", base.display()),
            })
        }
    }
}

fn new_folder(base: &Path, name: &str) -> std::io::Result<PathBuf> {
    let mut n = 0;
    loop {
        let p = base.join(if n == 0 {
            name.to_string()
        } else {
            format!("{name} ({n})")
        });
        match std::fs::create_dir(&p) {
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && n < 9999 => n += 1,
            r => return r.map(|()| p),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("toolbench-quick-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn out(cache: &Path, file: &str, name: &str) -> Out {
        let path = cache.join(file);
        std::fs::write(&path, file).unwrap();
        Out {
            path: path.to_string_lossy().into(),
            name: name.into(),
        }
    }

    #[test]
    fn a_request_is_read_once_and_only_from_the_menus_own_file() {
        let d = tmp("args");
        let pdf = d.join("a b.pdf");
        std::fs::write(&pdf, "x").unwrap();
        let text = format!("quick\tcompress-pdf\n{}\nC:\\gone.pdf\n", pdf.display());
        let args = |p: &Path| {
            [
                "toolkit.exe".into(),
                "--menu".into(),
                p.to_string_lossy().into(),
            ]
        };
        let ours = d.join("toolbench-menu-1.txt");
        std::fs::write(&ours, &text).unwrap();
        let j = from_args(&args(&ours)).unwrap();
        assert_eq!(
            (j.tool.as_deref(), j.files.len(), j.app),
            (Some("compress-pdf"), 1, false)
        );
        assert!(!ours.exists() && from_args(&args(&ours)).is_none());
        let dir = d.to_string_lossy().into_owned();
        let ask = |id: &str, p: &str| from_args(&["--folder".into(), id.into(), p.into()]);
        let j = ask("folder-compare", &dir).unwrap();
        assert!(j.app && j.folder.as_deref() == Some(dir.as_str()));
        assert_eq!(ask("x", "C:\"").unwrap().folder.as_deref(), Some("C:\\"));
        assert!(ask("../x", &dir).is_none() && ask("x", "C:\\not here").is_none());
        let other = d.join("notes.txt");
        std::fs::write(&other, &text).unwrap();
        assert!(from_args(&args(&other)).is_none() && other.exists());
        assert!(parse("quick\t-\n").unwrap().tool.is_none());
        assert!(parse("quick\t../x\n").is_none());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn saving_never_overwrites_and_stays_inside_the_folder() {
        let d = tmp("save");
        let (cache, base) = (d.join("cache"), d.join("base"));
        std::fs::create_dir_all(&cache).unwrap();
        std::fs::create_dir_all(&base).unwrap();
        std::fs::write(base.join("a.pdf"), "original").unwrap();
        let one = [out(&cache, "1", "a.pdf")];
        let got = save(&cache, &base, &one, None).unwrap();
        assert_eq!(got, [base.join("a (1).pdf").to_string_lossy()]);
        assert_eq!(
            std::fs::read_to_string(base.join("a.pdf")).unwrap(),
            "original"
        );
        let many = [
            out(&cache, "2", "x/b.txt"),
            out(&cache, "3", "..\\..\\c.txt"),
        ];
        save(&cache, &base, &many, Some("zip")).unwrap();
        assert!(base.join("zip/x/b.txt").exists() && base.join("zip/c.txt").exists());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_failed_save_leaves_nothing_behind() {
        let d = tmp("fail");
        let (cache, base) = (d.join("cache"), d.join("base"));
        std::fs::create_dir_all(&cache).unwrap();
        std::fs::create_dir_all(&base).unwrap();
        let bad = Out {
            path: d.join("outside").to_string_lossy().into(),
            name: "b".into(),
        };
        let outs = [out(&cache, "1", "a"), bad];
        assert!(save(&cache, &base, &outs, None).is_err());
        assert!(save(&cache, &base, &outs, Some("f")).is_err());
        assert_eq!(std::fs::read_dir(&base).unwrap().count(), 0);
        std::fs::remove_dir_all(&d).unwrap();
    }
}
