//! Heavy work off the UI thread: a small rayon pool, progress over a Channel, cancel by job id.
//! Inputs arrive as detached Android file descriptors (from the Kotlin plugin) or as paths
//! inside the app cache (outputs of an earlier tool). Outputs go to the app cache until saved.

use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

use engine::{archive, font, image, info, meta, ops, stego, Error};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct Jobs(Mutex<HashMap<u32, Arc<AtomicBool>>>);

/// At most 4 files at once: a decoded 12 MP photo is ~48 MB, and phones kill apps that use too much.
fn pool() -> &'static rayon::ThreadPool {
    static POOL: OnceLock<rayon::ThreadPool> = OnceLock::new();
    POOL.get_or_init(|| {
        let n = std::thread::available_parallelism().map_or(2, |n| n.get()).clamp(1, 4);
        rayon::ThreadPoolBuilder::new().num_threads(n).build().expect("thread pool")
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Src {
    pub name: String,
    pub fd: Option<i32>,
    pub path: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub index: usize,
    pub done: usize,
    pub total: usize,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutFile {
    /// The input it came from; for one-from-many tools, 0.
    pub index: usize,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub mime: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobResult {
    pub outputs: Vec<OutFile>,
    /// (input index, message) for inputs that failed; the rest still finished.
    pub errors: Vec<(usize, String)>,
    /// Text a job found rather than made (a hidden message).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

fn cache(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_cache_dir().map_err(|e| e.to_string())
}

/// Takes ownership of the descriptor, or opens a path that must be inside the app cache.
fn open(src: &Src, cache: &Path) -> Result<File, Error> {
    if let Some(fd) = src.fd {
        #[cfg(unix)]
        {
            use std::os::fd::FromRawFd;
            // SAFETY: the Kotlin plugin detached this descriptor for us; nothing else closes it.
            return Ok(unsafe { File::from_raw_fd(fd) });
        }
        #[cfg(not(unix))]
        return Err(Error::Engine(format!("file descriptors are Android only (fd {fd})")));
    }
    let p = src.path.as_deref().ok_or_else(|| Error::Engine("no file given".into()))?;
    // shortcut: only app-cache paths for now; the Windows build (phase 9) widens this to picked files.
    let real = Path::new(p).canonicalize()?;
    if !real.starts_with(cache.canonicalize()?) {
        return Err(Error::Engine("path outside the app cache".into()));
    }
    Ok(File::open(real)?)
}

fn read_all(mut f: File) -> Result<Vec<u8>, Error> {
    let mut v = Vec::new();
    f.read_to_end(&mut v)?;
    Ok(v)
}

/// A fresh folder for this job's outputs.
fn out_dir(cache: &Path, job: u32) -> Result<PathBuf, Error> {
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let dir = cache.join("out").join(format!("{job}-{}", SEQ.fetch_add(1, Ordering::Relaxed)));
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn stem(name: &str) -> &str {
    match name.rfind('.') {
        Some(i) if i > 0 => &name[..i],
        _ => name,
    }
}

#[tauri::command]
pub fn cancel_job(jobs: State<'_, Jobs>, id: u32) {
    if let Some(flag) = jobs.0.lock().unwrap().get(&id) {
        flag.store(true, Ordering::Relaxed);
    }
}

#[tauri::command]
pub async fn run_job(
    app: AppHandle,
    jobs: State<'_, Jobs>,
    id: u32,
    tool: String,
    files: Vec<Src>,
    opts: serde_json::Value,
    on_progress: Channel<Progress>,
) -> Result<JobResult, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    jobs.0.lock().unwrap().insert(id, cancel.clone());
    let cache = cache(&app)?;
    let result = tauri::async_runtime::spawn_blocking(move || {
        // Own every descriptor now, so each is closed even if the job stops early.
        let inputs: Vec<(String, Result<File, Error>)> = files.iter().map(|s| (s.name.clone(), open(s, &cache))).collect();
        let dir = out_dir(&cache, id)?;
        match tool.as_str() {
            "image-compressor" => compress_images(inputs, &dir, &opts, &cancel, &on_progress),
            "zip-creator" => zip(inputs, &dir, &opts, &cancel, &on_progress),
            "social-image" => {
                let o: image::CanvasOpts = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let out = image::canvas(&b, &o)?;
                    Ok((format!("{}-{}x{}.{}", stem(name), o.width, o.height, o.format.ext()), out, o.format.mime()))
                })
            }
            "image-ops" => {
                let p: ops::Pipeline = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                let suffix = opts.get("suffix").and_then(|v| v.as_str()).unwrap_or("").to_string();
                // shortcut: a missed size target still saves the smallest try; the UI shows each file's size.
                each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let o = ops::run(&b, &p)?;
                    Ok((format!("{}{suffix}.{}", stem(name), o.format.ext()), o.bytes, o.format.mime()))
                })
            }
            "image-info" => {
                let mode = opts.get("mode").and_then(|v| v.as_str()).unwrap_or("palette").to_string();
                let order: Vec<String> = inputs.iter().map(|(n, _)| n.clone()).collect();
                let texts = Mutex::new(Vec::new());
                let mut r = each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let (out, text, mime, ext) = match mode.as_str() {
                        "ascii" => {
                            let cols = opts.get("cols").and_then(|v| v.as_u64()).unwrap_or(100) as u32;
                            let ramp = opts.get("ramp").and_then(|v| v.as_str()).unwrap_or("@%#*+=-:. ");
                            let invert = opts.get("invert").and_then(|v| v.as_bool()).unwrap_or(false);
                            let t = info::ascii(&b, cols, ramp, invert)?;
                            (t.clone().into_bytes(), t, "text/plain", "txt")
                        }
                        "histogram" => {
                            let h = info::histogram(&b)?;
                            (h.png, h.text, "image/png", "png")
                        }
                        _ => {
                            let n = opts.get("colors").and_then(|v| v.as_u64()).unwrap_or(6) as usize;
                            let (list, png) = info::palette(&b, n)?;
                            // One "rrggbb share" line each; the TypeScript side names and formats them.
                            let t = list.iter().map(|(c, s)| format!("{:02x}{:02x}{:02x} {s:.4}", c[0], c[1], c[2])).collect::<Vec<_>>().join("\n");
                            (png, t, "image/png", "png")
                        }
                    };
                    texts.lock().unwrap().push((name.to_string(), text));
                    Ok((format!("{}-{mode}.{ext}", stem(name)), out, mime))
                })?;
                let mut t = texts.into_inner().unwrap();
                t.sort_by_key(|(n, _)| order.iter().position(|o| o == n));
                // Each file's text after a "## name" line, so the TypeScript side can split them.
                r.text = Some(t.into_iter().map(|(n, x)| format!("## {n}\n{x}")).collect::<Vec<_>>().join("\n\n"));
                Ok(r)
            }
            "image-compare" => {
                if inputs.len() != 2 {
                    return Err(Error::User("Pick exactly two photos to compare.".into()));
                }
                let mut it = inputs.into_iter();
                let (na, fa) = it.next().unwrap();
                let (_, fb) = it.next().unwrap();
                let (text, png) = info::compare(&fa.and_then(read_all)?, &fb.and_then(read_all)?)?;
                let name = format!("{}-differences.png", stem(&na));
                let path = dir.join(&name);
                std::fs::write(&path, &png)?;
                let _ = on_progress.send(Progress { index: 0, done: 2, total: 2, error: None });
                Ok(JobResult {
                    outputs: vec![OutFile { index: 0, path: path.to_string_lossy().into(), name, size: png.len() as u64, mime: "image/png".into() }],
                    errors: vec![],
                    text: Some(text),
                })
            }
            "exif-remover" => {
                let keep_icc = opts.get("keepIcc").and_then(|v| v.as_bool()).unwrap_or(true);
                each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let (out, ext) = meta::strip(&b, keep_icc)?;
                    let mime = match ext {
                        "png" => "image/png",
                        "webp" => "image/webp",
                        _ => "image/jpeg",
                    };
                    Ok((format!("{}.{ext}", stem(name)), out, mime))
                })
            }
            "font-converter" => {
                let to: font::Target = serde_json::from_value(opts.get("to").cloned().unwrap_or_default()).map_err(|e| Error::Engine(e.to_string()))?;
                each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let (out, ext) = font::convert(&b, to)?;
                    Ok((format!("{}.{ext}", stem(name)), out, if ext == "woff2" { "font/woff2" } else { "font/ttf" }))
                })
            }
            "steganography" => {
                let message = opts.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string();
                if opts.get("mode").and_then(|v| v.as_str()) == Some("reveal") {
                    let (_, file) = inputs.into_iter().next().ok_or_else(|| Error::User("Pick a picture.".into()))?;
                    let found = stego::reveal(&file.and_then(read_all)?)?;
                    let _ = on_progress.send(Progress { index: 0, done: 1, total: 1, error: None });
                    let text = String::from_utf8(found).map_err(|_| Error::User("The hidden data isn't text.".into()))?;
                    Ok(JobResult { outputs: vec![], errors: vec![], text: Some(text) })
                } else {
                    each_file(inputs, &dir, &cancel, &on_progress, |name, b| Ok((format!("{}-hidden.png", stem(name)), stego::hide(&b, message.as_bytes())?, "image/png")))
                }
            }
            _ => Err(Error::Engine(format!("no engine job for {tool}"))),
        }
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r.map_err(|e| e.to_string()));
    jobs.0.lock().unwrap().remove(&id);
    result
}

/// One output per input, in parallel: `work(name, bytes)` returns (output name, bytes, mime).
fn each_file(
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    cancel: &AtomicBool,
    progress: &Channel<Progress>,
    work: impl Fn(&str, Vec<u8>) -> Result<(String, Vec<u8>, &'static str), Error> + Sync,
) -> Result<JobResult, Error> {
    let total = inputs.len();
    let done = AtomicU32::new(0);
    let names = Mutex::new(HashSet::new());
    let results: Vec<(usize, Result<OutFile, Error>)> = pool().install(|| {
        inputs
            .into_par_iter()
            .enumerate()
            .map(|(i, (name, file))| {
                if cancel.load(Ordering::Relaxed) {
                    return (i, Err(Error::Cancelled));
                }
                let r = file.and_then(read_all).and_then(|b| work(&name, b)).and_then(|(n, out, mime)| {
                    let n = archive::unique_name(&n, &mut names.lock().unwrap());
                    let path = dir.join(&n);
                    std::fs::write(&path, &out)?;
                    Ok(OutFile { index: i, path: path.to_string_lossy().into(), name: n, size: out.len() as u64, mime: mime.into() })
                });
                let d = done.fetch_add(1, Ordering::Relaxed) as usize + 1;
                let error = r.as_ref().err().filter(|e| !matches!(e, Error::Cancelled)).map(|e| e.to_string());
                let _ = progress.send(Progress { index: i, done: d, total, error });
                (i, r)
            })
            .collect()
    });
    if cancel.load(Ordering::Relaxed) {
        return Err(Error::Cancelled);
    }
    let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
    for (i, r) in results {
        match r {
            Ok(f) => out.outputs.push(f),
            Err(e) => out.errors.push((i, e.to_string())),
        }
    }
    Ok(out)
}

fn compress_images(
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    opts: &serde_json::Value,
    cancel: &AtomicBool,
    progress: &Channel<Progress>,
) -> Result<JobResult, Error> {
    let o: image::CompressOpts = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
    let total = inputs.len();
    let done = AtomicU32::new(0);
    let names = Mutex::new(HashSet::new());
    let results: Vec<(usize, Result<OutFile, Error>)> = pool().install(|| {
        inputs
            .into_par_iter()
            .enumerate()
            .map(|(i, (name, file))| {
                if cancel.load(Ordering::Relaxed) {
                    return (i, Err(Error::Cancelled));
                }
                let r = file.and_then(read_all).and_then(|bytes| image::compress(&bytes, &o)).and_then(|out| {
                    let n = archive::unique_name(&format!("{}.{}", stem(&name), o.format.ext()), &mut names.lock().unwrap());
                    let path = dir.join(&n);
                    std::fs::write(&path, &out)?;
                    Ok(OutFile { index: i, path: path.to_string_lossy().into(), name: n, size: out.len() as u64, mime: o.format.mime().into() })
                });
                let d = done.fetch_add(1, Ordering::Relaxed) as usize + 1;
                let error = r.as_ref().err().filter(|e| !matches!(e, Error::Cancelled)).map(|e| e.to_string());
                let _ = progress.send(Progress { index: i, done: d, total, error });
                (i, r)
            })
            .collect()
    });
    if cancel.load(Ordering::Relaxed) {
        return Err(Error::Cancelled);
    }
    let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
    for (i, r) in results {
        match r {
            Ok(f) => out.outputs.push(f),
            Err(e) => out.errors.push((i, e.to_string())),
        }
    }
    Ok(out)
}

fn zip(
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    opts: &serde_json::Value,
    cancel: &AtomicBool,
    progress: &Channel<Progress>,
) -> Result<JobResult, Error> {
    let name = opts.get("name").and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()).unwrap_or("files");
    let name = archive::unique_name(&format!("{}.zip", stem(name.trim())), &mut HashSet::new());
    let path = dir.join(&name);
    let total = inputs.len();
    let out = File::create(&path)?;
    let files = inputs.into_iter().map(|(n, f)| f.map(|f| (n, f)));
    let r = archive::zip_files(out, files, |i| {
        let _ = progress.send(Progress { index: i, done: i + 1, total, error: None });
        !cancel.load(Ordering::Relaxed)
    });
    let mut file = match r {
        Ok(f) => f,
        Err(e) => {
            let _ = std::fs::remove_file(&path);
            return Err(e);
        }
    };
    file.flush()?;
    let size = file.metadata()?.len();
    Ok(JobResult {
        outputs: vec![OutFile { index: 0, path: path.to_string_lossy().into(), name, size, mime: "application/zip".into() }],
        errors: vec![],
        text: None,
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeOut {
    width: u32,
    height: u32,
    /// Cache path of a small JPEG, shown through the asset protocol.
    thumb: String,
}

#[tauri::command]
pub async fn probe_image(app: AppHandle, src: Src) -> Result<ProbeOut, String> {
    let cache = cache(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<ProbeOut, Error> {
        static SEQ: AtomicU32 = AtomicU32::new(0);
        let p = image::probe(&read_all(open(&src, &cache)?)?)?;
        let dir = cache.join("thumbs");
        std::fs::create_dir_all(&dir)?;
        let path = dir.join(format!("{}.jpg", SEQ.fetch_add(1, Ordering::Relaxed)));
        std::fs::write(&path, &p.thumb)?;
        Ok(ProbeOut { width: p.width, height: p.height, thumb: path.to_string_lossy().into() })
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub struct Estimate {
    before: u64,
    after: u64,
}

/// Estimates from a few files; the UI scales the ratio to the whole batch.
#[tauri::command]
pub async fn estimate_images(app: AppHandle, files: Vec<Src>, opts: image::CompressOpts) -> Result<Estimate, String> {
    let cache = cache(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Estimate, Error> {
        let inputs: Vec<Result<File, Error>> = files.iter().map(|s| open(s, &cache)).collect();
        let sizes: Vec<(u64, u64)> = pool().install(|| {
            inputs
                .into_par_iter()
                .filter_map(|f| {
                    let bytes = f.and_then(read_all).ok()?;
                    Some((bytes.len() as u64, image::estimate(&bytes, &opts).ok()?))
                })
                .collect()
        });
        Ok(Estimate { before: sizes.iter().map(|s| s.0).sum(), after: sizes.iter().map(|s| s.1).sum() })
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

/// Copies a cache output to a file the user chose (fd from the plugin).
#[tauri::command]
pub async fn copy_to_fd(app: AppHandle, path: String, fd: i32) -> Result<(), String> {
    let cache = cache(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<(), Error> {
        let mut from = open(&Src { name: String::new(), fd: None, path: Some(path) }, &cache)?;
        let mut to = open(&Src { name: String::new(), fd: Some(fd), path: None }, &cache)?;
        std::io::copy(&mut from, &mut to)?;
        to.sync_all()?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_text_fd(app: AppHandle, fd: i32, text: String) -> Result<(), String> {
    let cache = cache(&app)?;
    let mut f = open(&Src { name: String::new(), fd: Some(fd), path: None }, &cache).map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes()).and_then(|_| f.sync_all()).map_err(|e| e.to_string())
}

/// Raw bytes (a PNG drawn in the web view) to a file the user chose; the fd travels in a header.
#[tauri::command]
pub fn write_bytes_fd(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let cache = cache(&app)?;
    let fd: i32 = request.headers().get("fd").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok()).ok_or("no file to write to")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("expected raw bytes".into()) };
    let mut f = open(&Src { name: String::new(), fd: Some(fd), path: None }, &cache).map_err(|e| e.to_string())?;
    f.write_all(bytes).and_then(|_| f.sync_all()).map_err(|e| e.to_string())
}

/// Text from a picked file, for the text tools' Open file. Up to 10 MB; must be UTF-8.
#[tauri::command]
pub async fn read_text(app: AppHandle, src: Src) -> Result<String, String> {
    const MAX: u64 = 10 * 1024 * 1024;
    let cache = cache(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<String, Error> {
        let mut bytes = Vec::new();
        open(&src, &cache)?.take(MAX + 1).read_to_end(&mut bytes)?;
        if bytes.len() as u64 > MAX {
            return Err(Error::User("This file is over 10 MB. Text tools take up to 10 MB.".into()));
        }
        let bytes = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(&bytes).to_vec();
        String::from_utf8(bytes).map_err(|_| Error::User("This file isn't UTF-8 text.".into()))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

/// Up to 16 MB of a picked file from `offset`, as raw bytes (no JSON), for the inspect tools.
#[tauri::command]
pub async fn read_range(app: AppHandle, src: Src, offset: u64, len: u32) -> Result<tauri::ipc::Response, String> {
    use std::io::{Seek, SeekFrom};
    let cache = cache(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, Error> {
        let mut f = open(&src, &cache)?;
        f.seek(SeekFrom::Start(offset))?;
        let mut out = Vec::new();
        f.take(u64::from(len.min(16 << 20))).read_to_end(&mut out)?;
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
    .map(tauri::ipc::Response::new)
    .map_err(|e| e.to_string())
}

/// Outputs nobody saved are dropped at start-up.
pub fn clear_cache(app: &AppHandle) {
    if let Ok(c) = cache(app) {
        let _ = std::fs::remove_dir_all(c.join("out"));
        let _ = std::fs::remove_dir_all(c.join("thumbs"));
    }
}
