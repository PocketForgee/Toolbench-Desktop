//! Heavy work off the UI thread: a small rayon pool, progress over a Channel, cancel by job id.
//! Inputs arrive as detached Android file descriptors (from the Kotlin plugin) or as paths
//! inside the app cache (outputs of an earlier tool). Outputs go to the app cache until saved.

use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

use base64::Engine as _;
use engine::{Error, archive, exifdate, font, image, info, layout, meta, ops, pdfw, stego, trace};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct Jobs(Mutex<HashMap<u32, (String, Arc<AtomicBool>)>>);

#[cfg(desktop)]
impl Jobs {
    /// Cancels what a closed window left running: nobody can take its result any more.
    pub fn stop(&self, window: &str) {
        for (from, flag) in self.0.lock().unwrap().values() {
            if from == window {
                flag.store(true, Ordering::Relaxed);
            }
        }
    }
}

/// Files worked on at once. Phones: at most 4, as a decoded 12 MP photo is ~48 MB and Android kills apps that use too
/// much. A PC: every core, held to one file for each 2 GB of memory.
#[cfg(windows)]
fn most_files() -> usize {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    // SAFETY: plain numbers, for which zero is a value; the call reads dwLength and fills the rest.
    let m = unsafe {
        let mut m: MEMORYSTATUSEX = std::mem::zeroed();
        m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        GlobalMemoryStatusEx(&mut m);
        m
    };
    ((m.ullTotalPhys >> 31) as usize).clamp(2, 16)
}
#[cfg(not(windows))]
fn most_files() -> usize {
    4
}

fn pool() -> &'static rayon::ThreadPool {
    static POOL: OnceLock<rayon::ThreadPool> = OnceLock::new();
    POOL.get_or_init(|| {
        let n = std::thread::available_parallelism()
            .map_or(2, |n| n.get())
            .clamp(1, most_files());
        rayon::ThreadPoolBuilder::new()
            .num_threads(n)
            .build()
            .expect("thread pool")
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

pub(crate) fn cache(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_cache_dir().map_err(|e| e.to_string())
}

/// Takes ownership of the descriptor (on Windows, the open file it stands for: android-plugin/src/desktop.rs), or
/// opens a path that must be inside the app cache.
pub(crate) fn open(src: &Src, cache: &Path) -> Result<File, Error> {
    if let Some(fd) = src.fd {
        #[cfg(unix)]
        {
            use std::os::fd::FromRawFd;
            // SAFETY: the Kotlin plugin detached this descriptor for us; nothing else closes it.
            return Ok(unsafe { File::from_raw_fd(fd) });
        }
        #[cfg(windows)]
        return tauri_plugin_toolkit::desktop::take(fd)
            .ok_or_else(|| Error::Engine(format!("no open file {fd}")));
    }
    let p = src
        .path
        .as_deref()
        .ok_or_else(|| Error::Engine("no file given".into()))?;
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
    let dir = cache
        .join("out")
        .join(format!("{job}-{}", SEQ.fetch_add(1, Ordering::Relaxed)));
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
    if let Some((_, flag)) = jobs.0.lock().unwrap().get(&id) {
        flag.store(true, Ordering::Relaxed);
    }
}

#[tauri::command]
pub async fn run_job(
    webview: tauri::Webview,
    jobs: State<'_, Jobs>,
    id: u32,
    tool: String,
    files: Vec<Src>,
    opts: serde_json::Value,
    on_progress: Channel<Progress>,
) -> Result<JobResult, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    jobs.0
        .lock()
        .unwrap()
        .insert(id, (webview.label().into(), cancel.clone()));
    let cache = cache(webview.app_handle())?;
    // FFmpeg opens a picked file by its path on Windows; Android passes it the descriptor.
    #[cfg(windows)]
    let files: Vec<Src> = files
        .into_iter()
        .map(|mut s| {
            if let Some(p) = s.fd.and_then(tauri_plugin_toolkit::desktop::path_of) {
                s.path = Some(p.to_string_lossy().into_owned());
            }
            s
        })
        .collect();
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
            "image-compose" | "image-gif" => {
                let p: ops::Pipeline = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                let name = opts.get("name").and_then(|v| v.as_str()).unwrap_or("combined").to_string();
                let total = inputs.len();
                let mut files: Vec<Option<Result<File, Error>>> = inputs.into_iter().map(|(_, f)| Some(f)).collect();
                let mut load = |i: usize| -> Result<Vec<u8>, Error> {
                    if cancel.load(Ordering::Relaxed) {
                        return Err(Error::Cancelled);
                    }
                    let b = files[i].take().ok_or_else(|| Error::Engine("file read twice".into()))?.and_then(read_all)?;
                    let _ = on_progress.send(Progress { index: i, done: i + 1, total, error: None });
                    Ok(b)
                };
                let (bytes, ext, mime) = if tool == "image-gif" {
                    let side = opts.get("side").and_then(|v| v.as_u64()).unwrap_or(480) as u32;
                    let delay = opts.get("delay").and_then(|v| v.as_u64()).unwrap_or(500) as u32;
                    let looped = opts.get("loop").and_then(|v| v.as_bool()).unwrap_or(true);
                    (layout::gif(total, &mut load, side, delay, looped)?, "gif", "image/gif")
                } else {
                    let c: layout::Compose = serde_json::from_value(opts.get("layout").cloned().unwrap_or_default()).map_err(|e| Error::Engine(e.to_string()))?;
                    let o = ops::finish(layout::compose(total, &mut load, &c)?, None, &p)?;
                    (o.bytes, o.format.ext(), o.format.mime())
                };
                one_output(&dir, &format!("{name}.{ext}"), &bytes, mime, None)
            }
            "images-pdf" => {
                let o: pdfw::PdfOpts = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                let name = opts.get("name").and_then(|v| v.as_str()).unwrap_or("photos").to_string();
                // Optional steps per page (a scan's own corners and clean-up), in input order.
                let page_ops: Vec<Vec<ops::Op>> = serde_json::from_value(opts.get("pageOps").cloned().unwrap_or_else(|| serde_json::json!([]))).map_err(|e| Error::Engine(e.to_string()))?;
                let total = inputs.len();
                let mut files: Vec<Option<Result<File, Error>>> = inputs.into_iter().map(|(_, f)| Some(f)).collect();
                let pdf = pdfw::images_pdf(
                    total,
                    |i| {
                        if cancel.load(Ordering::Relaxed) {
                            return Err(Error::Cancelled);
                        }
                        let b = files[i].take().ok_or_else(|| Error::Engine("file read twice".into()))?.and_then(read_all)?;
                        let _ = on_progress.send(Progress { index: i, done: i + 1, total, error: None });
                        let img = image::decode(&b)?.to_rgba8();
                        match page_ops.get(i) {
                            Some(steps) => ops::apply_ops(img, steps),
                            None => Ok(img),
                        }
                    },
                    &o,
                )?;
                one_output(&dir, &format!("{name}.pdf"), &pdf, "application/pdf", None)
            }
            "exif-dates" => {
                let set = opts.get("set").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                let shift = opts.get("seconds").and_then(|v| v.as_i64()).unwrap_or(0);
                let step = opts.get("step").and_then(|v| v.as_i64()).unwrap_or(0);
                let base = if set.is_empty() {
                    None
                } else {
                    Some(exifdate::parse(&set).ok_or_else(|| Error::User("Write the date as 2026:12:13 10:30:00.".into()))?)
                };
                // In "set" mode each photo gets the date plus its place in the list times the step.
                let order: Vec<String> = inputs.iter().map(|(n, _)| n.clone()).collect();
                each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let change = match base {
                        Some(t) => exifdate::Change::Set(t + step * order.iter().position(|n| n == name).unwrap_or(0) as i64),
                        None => exifdate::Change::Shift(shift),
                    };
                    let (out, _) = exifdate::change_dates(&b, &change)?;
                    let (ext, mime) = if out.starts_with(&[0xFF, 0xD8]) { ("jpg", "image/jpeg") } else { ("tif", "image/tiff") };
                    Ok((format!("{}-redated.{ext}", stem(name)), out, mime))
                })
            }
            "image-trace" => {
                let colors = opts.get("colors").and_then(|v| v.as_u64()).unwrap_or(2) as usize;
                let detail = opts.get("detail").and_then(|v| v.as_u64()).unwrap_or(500) as u32;
                let smooth = opts.get("smooth").and_then(|v| v.as_bool()).unwrap_or(true);
                each_file(inputs, &dir, &cancel, &on_progress, |name, b| {
                    let svg = trace::trace(&b, colors, detail, smooth)?;
                    Ok((format!("{}.svg", stem(name)), svg.into_bytes(), "image/svg+xml"))
                })
            }
            "pdf" => {
                let op: engine::pdf::Op = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                pdf_job(&op, inputs, &dir, &cancel, &on_progress)
            }
            "doc-pdf" => {
                // Documents laid out by the engine (invoices, letters, certificates): one PDF per entry in `docs`.
                let docs = opts.get("docs").and_then(|v| v.as_array()).cloned().unwrap_or_default();
                if docs.is_empty() {
                    return Err(Error::User("There's nothing to put in the PDF yet.".into()));
                }
                let total = docs.len();
                let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
                let mut seen = HashSet::new();
                for (index, d) in docs.into_iter().enumerate() {
                    if cancel.load(Ordering::Relaxed) {
                        return Err(Error::Cancelled);
                    }
                    let base = d.get("name").and_then(|v| v.as_str()).unwrap_or("document").to_string();
                    let doc: engine::doc::Doc = serde_json::from_value(d).map_err(|e| Error::Engine(e.to_string()))?;
                    match engine::doc::render(&doc) {
                        Ok(pdf) => {
                            let name = engine::archive::unique_name(&format!("{base}.pdf"), &mut seen);
                            let path = dir.join(&name);
                            std::fs::write(&path, &pdf)?;
                            out.outputs.push(OutFile { index, path: path.to_string_lossy().into(), name, size: pdf.len() as u64, mime: "application/pdf".into() });
                        }
                        Err(Error::User(m)) => out.errors.push((index, m)),
                        Err(e) => return Err(e),
                    }
                    let _ = on_progress.send(Progress { index, done: index + 1, total, error: None });
                }
                Ok(out)
            }
            "write-files" => {
                // Files the app made itself (a canvas render): base64 in, saved like any job's outputs.
                let items = opts.get("items").and_then(|v| v.as_array()).cloned().unwrap_or_default();
                let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
                let mut seen = HashSet::new();
                for it in items {
                    let index = it.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
                    let name = engine::archive::unique_name(it.get("name").and_then(|v| v.as_str()).unwrap_or("file"), &mut seen);
                    let mime = it.get("mime").and_then(|v| v.as_str()).unwrap_or("application/octet-stream").to_string();
                    let bytes = base64::engine::general_purpose::STANDARD
                        .decode(it.get("data").and_then(|v| v.as_str()).unwrap_or(""))
                        .map_err(|_| Error::Engine("bad file data".into()))?;
                    let path = dir.join(&name);
                    std::fs::write(&path, &bytes)?;
                    out.outputs.push(OutFile { index, path: path.to_string_lossy().into(), name, size: bytes.len() as u64, mime });
                }
                Ok(out)
            }
            "image-split" => {
                let p: ops::Pipeline = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                let mode = opts.get("mode").and_then(|v| v.as_str()).unwrap_or("grid").to_string();
                let rows = opts.get("rows").and_then(|v| v.as_u64()).unwrap_or(1) as u32;
                let cols = opts.get("cols").and_then(|v| v.as_u64()).unwrap_or(3) as u32;
                let total = inputs.len();
                let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
                let mut seen = HashSet::new();
                for (i, (name, file)) in inputs.into_iter().enumerate() {
                    if cancel.load(Ordering::Relaxed) {
                        return Err(Error::Cancelled);
                    }
                    let r = (|| -> Result<Vec<Part>, Error> {
                        let b = file.and_then(read_all)?;
                        let mut parts = Vec::new();
                        if mode == "frames" {
                            let frames = layout::gif_frames(&b, 500)?;
                            let w = frames.len().to_string().len();
                            for (k, (f, ms)) in frames.into_iter().enumerate() {
                                let o = ops::finish(f, None, &p)?;
                                parts.push((format!("{}-frame{:0w$}-{ms}ms.{}", stem(&name), k + 1, o.format.ext()), o.bytes, o.format.mime()));
                            }
                        } else {
                            // The pipeline's steps (a crop to the right shape) run first, then the cut.
                            let img = ops::apply_ops(image::decode(&b)?.to_rgba8(), &p.ops)?;
                            let fmt = ops::Pipeline { ops: vec![], ..p.clone() };
                            let tiles = layout::split(&img, rows, cols)?;
                            let n = tiles.len();
                            for (k, t) in tiles.into_iter().enumerate() {
                                let o = ops::finish(t, ops::source_format(&b), &fmt)?;
                                // Instagram posts the last tile first, so number them in posting order too.
                                let post = n - k;
                                parts.push((format!("{}-{:02}-post{post}.{}", stem(&name), k + 1, o.format.ext()), o.bytes, o.format.mime()));
                            }
                        }
                        Ok(parts)
                    })();
                    match r {
                        Ok(parts) => {
                            for (n, bytes, mime) in parts {
                                let n = archive::unique_name(&n, &mut seen);
                                let path = dir.join(&n);
                                std::fs::write(&path, &bytes)?;
                                out.outputs.push(OutFile { index: i, path: path.to_string_lossy().into(), name: n, size: bytes.len() as u64, mime: mime.into() });
                            }
                            let _ = on_progress.send(Progress { index: i, done: i + 1, total, error: None });
                        }
                        Err(e) => {
                            let _ = on_progress.send(Progress { index: i, done: i + 1, total, error: Some(e.to_string()) });
                            out.errors.push((i, e.to_string()));
                        }
                    }
                }
                Ok(out)
            }
            "image-icons" => {
                // opts.set: [[path in the zip, size]], opts.ico: sizes for favicon.ico, opts.extra: [[path, text]].
                let set: Vec<(String, u32)> = serde_json::from_value(opts.get("set").cloned().unwrap_or_default()).map_err(|e| Error::Engine(e.to_string()))?;
                let ico: Vec<u32> = serde_json::from_value(opts.get("ico").cloned().unwrap_or_default()).unwrap_or_default();
                let extra: Vec<(String, String)> = serde_json::from_value(opts.get("extra").cloned().unwrap_or_default()).unwrap_or_default();
                let round = opts.get("round").and_then(|v| v.as_bool()).unwrap_or(false);
                let zip_name = opts.get("name").and_then(|v| v.as_str()).unwrap_or("icons").to_string();
                let (_, file) = inputs.into_iter().next().ok_or_else(|| Error::User("Pick a picture.".into()))?;
                let b = file.and_then(read_all)?;
                let mut files = layout::icons(&b, &set, round)?;
                if !ico.is_empty() {
                    files.insert(0, ("favicon.ico".into(), layout::multi_ico(&b, &ico)?));
                }
                files.extend(extra.into_iter().map(|(n, t)| (n, t.into_bytes())));
                let z = layout::zip_tree(&files)?;
                let _ = on_progress.send(Progress { index: 0, done: 1, total: 1, error: None });
                one_output(&dir, &format!("{zip_name}.zip"), &z, "application/zip", opts.get("note").and_then(|v| v.as_str()).map(String::from))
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
            "data" => {
                // Tables: Excel/CSV/JSON/SQLite in, CSV/XLSX/JSON out; the CSV Studio's index, pages and queries.
                let op: engine::data::Op = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                if let engine::data::Op::Page { index: Some(ix), .. } = &op {
                    inside_cache(Path::new(ix), &cache)?;
                }
                let files = owned(inputs)?;
                let total = files.len();
                let out = engine::data::run(&op, files, &dir, &cancel, |done, of| {
                    let _ = on_progress.send(Progress { index: done.saturating_sub(1), done, total: if of == 0 { 0 } else { total }, error: None });
                })?;
                made(out.files, out.text)
            }
            "unpack" => unpack_job(inputs, &dir, &opts, &cancel, &on_progress),
            "media" => media_job(&files, inputs, &dir, &opts, &cancel, &on_progress),
            "media-probe" => {
                let ff = engine::media::locate()?;
                let srcs = media_inputs(&files, &inputs);
                let mut list = Vec::new();
                for (i, (name, f)) in inputs.iter().enumerate() {
                    if cancel.load(Ordering::Relaxed) {
                        return Err(Error::Cancelled);
                    }
                    let (fd, path) = &srcs[i];
                    let p = match f {
                        Ok(_) => engine::media::probe(&ff, &engine::media::input_name(*fd, path), &fd.iter().copied().collect::<Vec<_>>())
                            .unwrap_or_else(|e| serde_json::json!({ "error": e.to_string() })),
                        Err(e) => serde_json::json!({ "error": e.to_string() }),
                    };
                    list.push(serde_json::json!({ "name": name, "probe": p }));
                    let _ = on_progress.send(Progress { index: i, done: i + 1, total: inputs.len(), error: None });
                }
                Ok(JobResult { outputs: vec![], errors: vec![], text: Some(serde_json::Value::Array(list).to_string()) })
            }
            "tar-gz" => {
                let files = owned(inputs)?;
                let base = opts.get("name").and_then(|v| v.as_str()).map(str::trim).filter(|s| !s.is_empty()).unwrap_or("files");
                let name = archive::unique_name(&format!("{base}.tar.gz"), &mut HashSet::new());
                let path = dir.join(&name);
                let total = files.len();
                let w = std::io::BufWriter::new(File::create(&path)?);
                match engine::unpack::tar_gz(w, files, &cancel, |i| {
                    let _ = on_progress.send(Progress { index: i, done: i + 1, total, error: None });
                }) {
                    Ok(mut w) => w.flush()?,
                    Err(e) => {
                        let _ = std::fs::remove_file(&path);
                        return Err(e);
                    }
                }
                made(vec![(name, path, "application/gzip")], None)
            }
            "encrypt-file" | "decrypt-file" => {
                let password = opts.get("password").and_then(|v| v.as_str()).unwrap_or("").to_string();
                if password.is_empty() {
                    return Err(Error::User("Enter a password.".into()));
                }
                let enc = tool == "encrypt-file";
                let total = inputs.len();
                let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
                let mut seen = HashSet::new();
                for (index, (name, f)) in inputs.into_iter().enumerate() {
                    let target = if enc {
                        format!("{name}{}", engine::files::EXT)
                    } else {
                        name.strip_suffix(engine::files::EXT).map_or_else(|| format!("{}-decrypted", stem(&name)), str::to_string)
                    };
                    let target = archive::unique_name(&target, &mut seen);
                    let path = dir.join(&target);
                    let r = f.and_then(|f| {
                        let size = f.metadata()?.len();
                        let mut w = std::io::BufWriter::new(File::create(&path)?);
                        let rd = std::io::BufReader::new(f);
                        if enc {
                            engine::files::encrypt(rd, size, &mut w, &password, &cancel, |_| {})?;
                        } else {
                            engine::files::decrypt(rd, size, &mut w, &password, &cancel, |_| {})?;
                        }
                        w.flush()?;
                        Ok(())
                    });
                    match r {
                        Ok(()) => {
                            let size = std::fs::metadata(&path)?.len();
                            out.outputs.push(OutFile { index, path: path.to_string_lossy().into(), name: target.clone(), size, mime: mime_of(&target).into() });
                        }
                        Err(e) => {
                            let _ = std::fs::remove_file(&path);
                            match e {
                                Error::User(m) => out.errors.push((index, m)),
                                e => return Err(e),
                            }
                        }
                    }
                    let _ = on_progress.send(Progress { index, done: index + 1, total, error: None });
                }
                Ok(out)
            }
            "split-file" => {
                if opts.get("mode").and_then(|v| v.as_str()) == Some("join") {
                    let files = owned(inputs)?;
                    let tmp = dir.join("joined.part");
                    let mut w = std::io::BufWriter::new(File::create(&tmp)?);
                    let stem_name = match engine::files::join(files, &mut w, &cancel) {
                        Ok(n) => n,
                        Err(e) => {
                            drop(w);
                            let _ = std::fs::remove_file(&tmp);
                            return Err(e);
                        }
                    };
                    w.flush()?;
                    drop(w);
                    let name = archive::unique_name(&stem_name, &mut HashSet::new());
                    let path = dir.join(&name);
                    std::fs::rename(&tmp, &path)?;
                    let mime = mime_of(&name);
                    made(vec![(name, path, mime)], None)
                } else {
                    let part = opts.get("part").and_then(|v| v.as_u64()).unwrap_or(0);
                    let (name, f) = inputs.into_iter().next().ok_or_else(|| Error::User("Pick a file.".into()))?;
                    let f = f?;
                    let size = f.metadata()?.len();
                    let parts = engine::files::split(&name, std::io::BufReader::new(f), size, part, &dir, &cancel)?;
                    let n = parts.len();
                    Ok(JobResult {
                        outputs: parts.into_iter().map(|(name, path, size)| OutFile { index: 0, path: path.to_string_lossy().into(), name, size, mime: "application/octet-stream".into() }).collect(),
                        errors: vec![],
                        text: Some(format!("{n} parts. Keep them together; join them with this tool to get the file back.")),
                    })
                }
            }
            "office-clean" => {
                let total = inputs.len();
                let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
                let mut seen = HashSet::new();
                let mut report = Vec::new();
                for (index, (name, f)) in inputs.into_iter().enumerate() {
                    match f.and_then(|f| engine::files::clean_office(&name, f)) {
                        Ok((bytes, found)) => {
                            let target = archive::unique_name(&name, &mut seen);
                            let path = dir.join(&target);
                            std::fs::write(&path, &bytes)?;
                            report.push(if found.is_empty() { format!("{name}: no personal details were stored.") } else { format!("{name}, cleared:\n  {}", found.join("\n  ")) });
                            out.outputs.push(OutFile { index, path: path.to_string_lossy().into(), name: target.clone(), size: bytes.len() as u64, mime: mime_of(&target).into() });
                        }
                        Err(Error::User(m)) => out.errors.push((index, m)),
                        Err(e) => return Err(e),
                    }
                    let _ = on_progress.send(Progress { index, done: index + 1, total, error: None });
                }
                out.text = Some(report.join("\n\n"));
                Ok(out)
            }
            "copy-as" => {
                // Batch Rename: each input copied under the name the web view worked out.
                let names: Vec<String> = opts.get("names").and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default();
                if names.len() != inputs.len() {
                    return Err(Error::Engine("one new name per file".into()));
                }
                let total = inputs.len();
                let mut out = JobResult { outputs: vec![], errors: vec![], text: None };
                let mut seen = HashSet::new();
                for (index, ((_, f), want)) in inputs.into_iter().zip(names).enumerate() {
                    if cancel.load(Ordering::Relaxed) {
                        return Err(Error::Cancelled);
                    }
                    let name = archive::unique_name(&want, &mut seen);
                    let path = dir.join(&name);
                    let mut f = f?;
                    let size = std::io::copy(&mut f, &mut std::io::BufWriter::new(File::create(&path)?))?;
                    out.outputs.push(OutFile { index, path: path.to_string_lossy().into(), name: name.clone(), size, mime: mime_of(&name).into() });
                    let _ = on_progress.send(Progress { index, done: index + 1, total, error: None });
                }
                Ok(out)
            }
            "formats" => {
                let op: engine::formats::Op = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                parts_job(inputs, &dir, &cancel, &on_progress, |name, b| engine::formats::each(&op, name, b))
            }
            "photo-prints" => {
                // Fingerprints for Similar Photo Finder, in parallel; the web view groups them.
                let total = inputs.len();
                let done = AtomicU32::new(0);
                let rows: Vec<(usize, Result<serde_json::Value, Error>)> = pool().install(|| {
                    inputs
                        .into_par_iter()
                        .enumerate()
                        .map(|(index, (name, f))| {
                            let r = if cancel.load(Ordering::Relaxed) {
                                Err(Error::Cancelled)
                            } else {
                                f.and_then(|f| {
                                    let size = f.metadata()?.len();
                                    let p = engine::formats::print(&read_all(f)?)?;
                                    Ok(serde_json::json!({ "index": index, "name": name, "size": size, "hash": p.hash, "sharp": p.sharp, "w": p.w, "h": p.h }))
                                })
                            };
                            let d = done.fetch_add(1, Ordering::Relaxed) as usize + 1;
                            let _ = on_progress.send(Progress { index, done: d, total, error: None });
                            (index, r)
                        })
                        .collect()
                });
                let mut ok = Vec::new();
                let mut errors = Vec::new();
                for (i, r) in rows {
                    match r {
                        Ok(v) => ok.push(v),
                        Err(Error::Cancelled) => return Err(Error::Cancelled),
                        Err(e) => errors.push((i, e.to_string())),
                    }
                }
                Ok(JobResult { outputs: vec![], errors, text: Some(serde_json::Value::Array(ok).to_string()) })
            }
            "takeout" => {
                let o: engine::formats::TakeoutOpts = serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
                let files = owned(inputs)?;
                let (written, report) = engine::formats::takeout(files, &dir, &o, &cancel, |done, total| {
                    let _ = on_progress.send(Progress { index: done.saturating_sub(1), done, total, error: None });
                })?;
                Ok(JobResult {
                    outputs: written
                        .into_iter()
                        .enumerate()
                        .map(|(index, (name, path, size))| OutFile { index, mime: mime_of(&name).into(), path: path.to_string_lossy().into(), name, size })
                        .collect(),
                    errors: vec![],
                    text: Some(report),
                })
            }
            "comic-pdf" => {
                // Comic Reader: the archive's pictures, in reading order, as PDF pages for the viewer.
                let (name, f) = inputs.into_iter().next().ok_or_else(|| Error::User("Pick a comic.".into()))?;
                let f = f?;
                let scratch = dir.join("pages");
                std::fs::create_dir_all(&scratch)?;
                let r = (|| {
                    let written = engine::unpack::extract(&name, f, None, &scratch, &cancel)?;
                    let pages = engine::formats::comic_pages(&written);
                    if pages.is_empty() {
                        return Err(Error::User("This comic has no pages: there are no pictures inside it.".into()));
                    }
                    let total = pages.len();
                    let o: pdfw::PdfOpts = serde_json::from_value(serde_json::json!({ "page": "fit", "quality": 85, "maxSide": 2400 })).map_err(|e| Error::Engine(e.to_string()))?;
                    let pdf = pdfw::images_pdf(
                        total,
                        |i| {
                            if cancel.load(Ordering::Relaxed) {
                                return Err(Error::Cancelled);
                            }
                            let _ = on_progress.send(Progress { index: 0, done: i + 1, total, error: None });
                            Ok(image::decode(&std::fs::read(&pages[i].1)?)?.to_rgba8())
                        },
                        &o,
                    )?;
                    one_output(&dir, &format!("{}.pdf", archive_stem(&name)), &pdf, "application/pdf", Some(format!("{total} pages.")))
                })();
                let _ = std::fs::remove_dir_all(&scratch);
                r
            }
            "hash-files" => {
                let total = inputs.len();
                let mut rows = Vec::new();
                let mut errors = Vec::new();
                for (index, (name, f)) in inputs.into_iter().enumerate() {
                    match f.and_then(|f| Ok((f.metadata()?.len(), engine::files::hash(std::io::BufReader::new(f), &cancel)?))) {
                        Ok((size, hash)) => rows.push(serde_json::json!({ "name": name, "size": size, "hash": hash })),
                        Err(Error::User(m)) => errors.push((index, m)),
                        Err(e) => return Err(e),
                    }
                    let _ = on_progress.send(Progress { index, done: index + 1, total, error: None });
                }
                Ok(JobResult { outputs: vec![], errors, text: Some(serde_json::Value::Array(rows).to_string()) })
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

/// One file a job made: name, bytes, MIME type.
type Part = (String, Vec<u8>, &'static str);

fn write_parts(
    out: &mut JobResult,
    dir: &Path,
    index: usize,
    parts: Vec<Part>,
    seen: &mut HashSet<String>,
) -> Result<(), Error> {
    for (n, bytes, mime) in parts {
        let n = archive::unique_name(&n, seen);
        let path = dir.join(&n);
        std::fs::write(&path, &bytes)?;
        out.outputs.push(OutFile {
            index,
            path: path.to_string_lossy().into(),
            name: n,
            size: bytes.len() as u64,
            mime: mime.into(),
        });
    }
    Ok(())
}

/// PDF ops (crates/engine/src/pdf.rs): one result from all files (merge), or each file in parallel.
fn pdf_job(
    op: &engine::pdf::Op,
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    cancel: &AtomicBool,
    progress: &Channel<Progress>,
) -> Result<JobResult, Error> {
    let total = inputs.len();
    let mut out = JobResult {
        outputs: vec![],
        errors: vec![],
        text: None,
    };
    let mut seen = HashSet::new();
    if op.combines() {
        let mut files = Vec::with_capacity(total);
        for (name, f) in inputs {
            if cancel.load(Ordering::Relaxed) {
                return Err(Error::Cancelled);
            }
            files.push((name, f.and_then(read_all)?));
        }
        let r = engine::pdf::combine(op, files, |i| {
            let _ = progress.send(Progress {
                index: i,
                done: i + 1,
                total,
                error: None,
            });
        })?;
        out.text = r.text;
        write_parts(&mut out, dir, 0, r.files, &mut seen)?;
        return Ok(out);
    }
    parts_job(inputs, dir, cancel, progress, |name, b| {
        engine::pdf::each(op, name, b)
    })
}

/// Each input in parallel through `work`, which makes files and an optional report (PDF ops, file formats).
fn parts_job(
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    cancel: &AtomicBool,
    progress: &Channel<Progress>,
    work: impl Fn(&str, &[u8]) -> Result<engine::pdf::Out, Error> + Sync,
) -> Result<JobResult, Error> {
    let total = inputs.len();
    let mut out = JobResult {
        outputs: vec![],
        errors: vec![],
        text: None,
    };
    let mut seen = HashSet::new();
    let done = AtomicU32::new(0);
    let results: Vec<(usize, String, Result<engine::pdf::Out, Error>)> = pool().install(|| {
        inputs
            .into_par_iter()
            .enumerate()
            .map(|(i, (name, file))| {
                let r = if cancel.load(Ordering::Relaxed) {
                    Err(Error::Cancelled)
                } else {
                    file.and_then(read_all).and_then(|b| work(&name, &b))
                };
                let d = done.fetch_add(1, Ordering::Relaxed) as usize + 1;
                let error = r
                    .as_ref()
                    .err()
                    .filter(|e| !matches!(e, Error::Cancelled))
                    .map(|e| e.to_string());
                let _ = progress.send(Progress {
                    index: i,
                    done: d,
                    total,
                    error,
                });
                (i, name, r)
            })
            .collect()
    });
    let mut texts = Vec::new();
    for (i, name, r) in results {
        match r {
            Ok(o) => {
                write_parts(&mut out, dir, i, o.files, &mut seen)?;
                texts.extend(o.text.map(|t| (name, t)));
            }
            Err(Error::Cancelled) => return Err(Error::Cancelled),
            Err(e) => out.errors.push((i, e.to_string())),
        }
    }
    // One file's report as is; several under "## name" lines, as image-info does.
    out.text = match texts.len() {
        0 => None,
        1 if total == 1 => texts.pop().map(|t| t.1),
        _ => Some(
            texts
                .into_iter()
                .map(|(n, t)| format!("## {n}\n{}", t.trim_end()))
                .collect::<Vec<_>>()
                .join("\n\n"),
        ),
    };
    Ok(out)
}

fn one_output(
    dir: &Path,
    name: &str,
    bytes: &[u8],
    mime: &str,
    text: Option<String>,
) -> Result<JobResult, Error> {
    let path = dir.join(name);
    std::fs::write(&path, bytes)?;
    Ok(JobResult {
        outputs: vec![OutFile {
            index: 0,
            path: path.to_string_lossy().into(),
            name: name.into(),
            size: bytes.len() as u64,
            mime: mime.into(),
        }],
        errors: vec![],
        text,
    })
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
                let r = file
                    .and_then(read_all)
                    .and_then(|b| work(&name, b))
                    .and_then(|(n, out, mime)| {
                        let n = archive::unique_name(&n, &mut names.lock().unwrap());
                        let path = dir.join(&n);
                        std::fs::write(&path, &out)?;
                        Ok(OutFile {
                            index: i,
                            path: path.to_string_lossy().into(),
                            name: n,
                            size: out.len() as u64,
                            mime: mime.into(),
                        })
                    });
                let d = done.fetch_add(1, Ordering::Relaxed) as usize + 1;
                let error = r
                    .as_ref()
                    .err()
                    .filter(|e| !matches!(e, Error::Cancelled))
                    .map(|e| e.to_string());
                let _ = progress.send(Progress {
                    index: i,
                    done: d,
                    total,
                    error,
                });
                (i, r)
            })
            .collect()
    });
    if cancel.load(Ordering::Relaxed) {
        return Err(Error::Cancelled);
    }
    let mut out = JobResult {
        outputs: vec![],
        errors: vec![],
        text: None,
    };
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
    let o: image::CompressOpts =
        serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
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
                let r = file
                    .and_then(read_all)
                    .and_then(|bytes| image::compress(&bytes, &o))
                    .and_then(|out| {
                        let n = archive::unique_name(
                            &format!("{}.{}", stem(&name), o.format.ext()),
                            &mut names.lock().unwrap(),
                        );
                        let path = dir.join(&n);
                        std::fs::write(&path, &out)?;
                        Ok(OutFile {
                            index: i,
                            path: path.to_string_lossy().into(),
                            name: n,
                            size: out.len() as u64,
                            mime: o.format.mime().into(),
                        })
                    });
                let d = done.fetch_add(1, Ordering::Relaxed) as usize + 1;
                let error = r
                    .as_ref()
                    .err()
                    .filter(|e| !matches!(e, Error::Cancelled))
                    .map(|e| e.to_string());
                let _ = progress.send(Progress {
                    index: i,
                    done: d,
                    total,
                    error,
                });
                (i, r)
            })
            .collect()
    });
    if cancel.load(Ordering::Relaxed) {
        return Err(Error::Cancelled);
    }
    let mut out = JobResult {
        outputs: vec![],
        errors: vec![],
        text: None,
    };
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
    let name = opts
        .get("name")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("files");
    let name = archive::unique_name(&format!("{}.zip", stem(name.trim())), &mut HashSet::new());
    let path = dir.join(&name);
    let total = inputs.len();
    let out = File::create(&path)?;
    let files = inputs.into_iter().map(|(n, f)| f.map(|f| (n, f)));
    let password = opts
        .get("password")
        .and_then(|v| v.as_str())
        .filter(|p| !p.is_empty());
    let r = archive::zip_files(out, files, password, |i| {
        let _ = progress.send(Progress {
            index: i,
            done: i + 1,
            total,
            error: None,
        });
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
        outputs: vec![OutFile {
            index: 0,
            path: path.to_string_lossy().into(),
            name,
            size,
            mime: "application/zip".into(),
        }],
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
pub async fn probe_image(app: AppHandle, src: Src, side: Option<u32>) -> Result<ProbeOut, String> {
    let cache = cache(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<ProbeOut, Error> {
        static SEQ: AtomicU32 = AtomicU32::new(0);
        let p = image::probe_at(&read_all(open(&src, &cache)?)?, side.unwrap_or(104))?;
        let dir = cache.join("thumbs");
        std::fs::create_dir_all(&dir)?;
        let path = dir.join(format!("{}.jpg", SEQ.fetch_add(1, Ordering::Relaxed)));
        std::fs::write(&path, &p.thumb)?;
        Ok(ProbeOut {
            width: p.width,
            height: p.height,
            thumb: path.to_string_lossy().into(),
        })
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
pub async fn estimate_images(
    app: AppHandle,
    files: Vec<Src>,
    opts: image::CompressOpts,
) -> Result<Estimate, String> {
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
        Ok(Estimate {
            before: sizes.iter().map(|s| s.0).sum(),
            after: sizes.iter().map(|s| s.1).sum(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

/// Copies a cache output to a file the user chose (fd from the plugin).
#[tauri::command]
pub async fn copy_to_fd(app: AppHandle, path: String, fd: i32) -> Result<(), String> {
    let cache = cache(&app)?;
    #[cfg(windows)]
    let target = tauri_plugin_toolkit::desktop::path_of(fd);
    tauri::async_runtime::spawn_blocking(move || -> Result<(), Error> {
        let mut from = open(
            &Src {
                name: String::new(),
                fd: None,
                path: Some(path),
            },
            &cache,
        )?;
        let mut to = open(
            &Src {
                name: String::new(),
                fd: Some(fd),
                path: None,
            },
            &cache,
        )?;
        let r = std::io::copy(&mut from, &mut to).and_then(|_| to.sync_all());
        #[cfg(windows)]
        if r.is_err() {
            // A cut-off file under the right name looks like a good one.
            drop(to);
            let _ = target.map(std::fs::remove_file);
        }
        Ok(r?)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_text_fd(app: AppHandle, fd: i32, text: String) -> Result<(), String> {
    let cache = cache(&app)?;
    let mut f = open(
        &Src {
            name: String::new(),
            fd: Some(fd),
            path: None,
        },
        &cache,
    )
    .map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes())
        .and_then(|_| f.sync_all())
        .map_err(|e| e.to_string())
}

/// The bytes of a raw-body command. Desktop sends them raw; Android's web view can't hand a request body to
/// the app, so Tauri posts them as JSON there: `{"b64": "..."}` from `bytesBody` (src/core/ipc.ts), or a plain
/// array of numbers from anything else. An empty body is refused, so nothing is saved as an empty file.
pub(crate) fn body_bytes(
    body: &tauri::ipc::InvokeBody,
) -> Result<std::borrow::Cow<'_, [u8]>, String> {
    use std::borrow::Cow;
    let bytes: Cow<'_, [u8]> = match body {
        tauri::ipc::InvokeBody::Raw(b) => Cow::Borrowed(b),
        tauri::ipc::InvokeBody::Json(v) => {
            if let Some(s) = v.get("b64").and_then(|s| s.as_str()) {
                Cow::Owned(
                    base64::engine::general_purpose::STANDARD
                        .decode(s)
                        .map_err(|e| format!("the file's bytes were damaged on the way: {e}"))?,
                )
            } else if let Some(a) = v.as_array() {
                Cow::Owned(
                    a.iter()
                        .map(|n| n.as_u64().and_then(|n| u8::try_from(n).ok()))
                        .collect::<Option<Vec<u8>>>()
                        .ok_or("the file's bytes were damaged on the way")?,
                )
            } else {
                return Err("no file bytes arrived".into());
            }
        }
    };
    if bytes.is_empty() {
        return Err("there was nothing to save (0 bytes)".into());
    }
    Ok(bytes)
}

/// Raw bytes (a PNG drawn in the web view) to a file the user chose; the fd travels in a header.
#[tauri::command]
pub fn write_bytes_fd(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let cache = cache(&app)?;
    let fd: i32 = request
        .headers()
        .get("fd")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("no file to write to")?;
    let bytes = body_bytes(request.body())?;
    #[cfg(windows)]
    let target = tauri_plugin_toolkit::desktop::path_of(fd);
    let mut f = open(
        &Src {
            name: String::new(),
            fd: Some(fd),
            path: None,
        },
        &cache,
    )
    .map_err(|e| e.to_string())?;
    let r = f.write_all(&bytes).and_then(|_| f.sync_all());
    #[cfg(windows)]
    if r.is_err() {
        drop(f);
        let _ = target.map(std::fs::remove_file);
    }
    r.map_err(|e| e.to_string())
}

/// Bytes the web view made (a PNG of a title, a list for FFmpeg) into a fresh app-cache folder; returns the path,
/// which later jobs take as an input. The name travels in a header and is flattened to a plain file name.
#[tauri::command]
pub fn write_cache(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let cache = cache(&app)?;
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .map(|n| archive::unique_name(n, &mut HashSet::new()))
        .ok_or("no file name")?;
    let bytes = body_bytes(request.body())?;
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let dir = cache.join("made").join(format!(
        "{}-{}",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(name);
    std::fs::write(&path, &*bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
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
            return Err(Error::User(
                "This file is over 10 MB. Text tools take up to 10 MB.".into(),
            ));
        }
        let bytes = bytes
            .strip_prefix(b"\xEF\xBB\xBF")
            .unwrap_or(&bytes)
            .to_vec();
        String::from_utf8(bytes).map_err(|_| Error::User("This file isn't UTF-8 text.".into()))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

/// Up to 16 MB of a picked file from `offset`, as raw bytes (no JSON), for the inspect tools.
#[tauri::command]
pub async fn read_range(
    app: AppHandle,
    src: Src,
    offset: u64,
    len: u32,
) -> Result<tauri::ipc::Response, String> {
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
        // Windows never empties an app's cache by itself, as Android does.
        #[cfg(windows)]
        for made in ["made", "converted", "pasted"] {
            let _ = std::fs::remove_dir_all(c.join(made));
        }
    }
}

/// Every input opened, or the first error.
fn owned(inputs: Vec<(String, Result<File, Error>)>) -> Result<Vec<(String, File)>, Error> {
    inputs.into_iter().map(|(n, f)| f.map(|f| (n, f))).collect()
}

/// Engine outputs as job results, with their sizes.
fn made(
    files: Vec<(String, PathBuf, &'static str)>,
    text: Option<String>,
) -> Result<JobResult, Error> {
    let mut outputs = Vec::with_capacity(files.len());
    for (name, path, mime) in files {
        let size = std::fs::metadata(&path)?.len();
        outputs.push(OutFile {
            index: 0,
            path: path.to_string_lossy().into(),
            name,
            size,
            mime: mime.into(),
        });
    }
    Ok(JobResult {
        outputs,
        errors: vec![],
        text,
    })
}

/// A path the web view sent back (a table index) must be one of ours.
fn inside_cache(p: &Path, cache: &Path) -> Result<(), Error> {
    if p.canonicalize()?.starts_with(cache.canonicalize()?) {
        Ok(())
    } else {
        Err(Error::Engine("path outside the app cache".into()))
    }
}

/// The MIME type to save a file under, from its extension.
pub(crate) fn mime_of(name: &str) -> &'static str {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "txt" | "md" | "log" => "text/plain",
        "csv" => "text/csv",
        "json" => "application/json",
        "html" | "htm" => "text/html",
        "xml" => "text/xml",
        "pdf" => "application/pdf",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "mp3" => "audio/mpeg",
        "m4a" => "audio/mp4",
        "wav" => "audio/wav",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mkv" => "video/x-matroska",
        "mov" => "video/quicktime",
        "ogg" | "oga" => "audio/ogg",
        "opus" => "audio/opus",
        "flac" => "audio/flac",
        "aac" => "audio/aac",
        "srt" => "application/x-subrip",
        "vtt" => "text/vtt",
        "zip" => "application/zip",
        "gz" | "tgz" => "application/gzip",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "odt" => "application/vnd.oasis.opendocument.text",
        "ods" => "application/vnd.oasis.opendocument.spreadsheet",
        "odp" => "application/vnd.oasis.opendocument.presentation",
        "apk" => "application/vnd.android.package-archive",
        _ => "application/octet-stream",
    }
}

/// The folder an archive extracts into: "photos.tar.gz" → "photos".
fn archive_stem(name: &str) -> &str {
    let lower = name.to_ascii_lowercase();
    for e in [
        ".tar.gz", ".tar.zst", ".tgz", ".tzst", ".tar", ".zip", ".7z", ".rar", ".gz", ".zst",
    ] {
        if lower.ends_with(e) && name.len() > e.len() {
            return &name[..name.len() - e.len()];
        }
    }
    stem(name)
}

/// Lists archives (mode "list") or extracts each into its own folder; outputs are named "folder/path".
fn unpack_job(
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    opts: &serde_json::Value,
    cancel: &AtomicBool,
    progress: &Channel<Progress>,
) -> Result<JobResult, Error> {
    let password = opts
        .get("password")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty());
    let list_only = opts.get("mode").and_then(|v| v.as_str()) == Some("list");
    let total = inputs.len();
    let mut out = JobResult {
        outputs: vec![],
        errors: vec![],
        text: None,
    };
    let mut listing = Vec::new();
    let mut roots = HashSet::new();
    for (index, (name, f)) in inputs.into_iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            return Err(Error::Cancelled);
        }
        let r = f.and_then(|f| {
            if list_only {
                let entries = engine::unpack::list(&name, f, password, dir)?;
                listing.push(serde_json::json!({ "name": name, "entries": entries }));
                return Ok(());
            }
            let folder = archive::unique_name(archive_stem(&name), &mut roots);
            let root = dir.join(&folder);
            std::fs::create_dir_all(&root)?;
            match engine::unpack::extract(&name, f, password, &root, cancel) {
                Ok(written) => {
                    for (rel, path, size) in written {
                        let mime = mime_of(&rel);
                        out.outputs.push(OutFile {
                            index,
                            path: path.to_string_lossy().into(),
                            name: format!("{folder}/{rel}"),
                            size,
                            mime: mime.into(),
                        });
                    }
                    Ok(())
                }
                Err(e) => {
                    let _ = std::fs::remove_dir_all(&root);
                    Err(e)
                }
            }
        });
        match r {
            Ok(()) => {}
            Err(Error::User(m)) => out.errors.push((index, m)),
            Err(e) => return Err(e),
        }
        let _ = progress.send(Progress {
            index,
            done: index + 1,
            total,
            error: None,
        });
    }
    if list_only {
        out.text = Some(serde_json::Value::Array(listing).to_string());
    }
    Ok(out)
}

/// Each input as FFmpeg reaches it: Android passes the picked file's descriptor to the child, Windows its path.
fn media_inputs(
    files: &[Src],
    inputs: &[(String, Result<File, Error>)],
) -> Vec<(Option<i32>, PathBuf)> {
    files
        .iter()
        .zip(inputs)
        .map(|(s, (_, f))| {
            #[cfg(unix)]
            if let Ok(f) = f {
                use std::os::fd::AsRawFd;
                return (Some(f.as_raw_fd()), PathBuf::new());
            }
            let _ = f;
            (None, PathBuf::from(s.path.clone().unwrap_or_default()))
        })
        .collect()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MediaOpts {
    /// FFmpeg arguments with placeholders: {in} (this file, when `each`), {in0}.. (all files), {out}, and {v}
    /// (the video encoder: `hw` first, then `alt` on Windows, and `sw` when those fail or this system has none). Paths of our own only: no others pass.
    args: Vec<String>,
    /// The output's name; {stem} is the input's name without its extension. A %03d makes a numbered sequence.
    out: String,
    #[serde(default)]
    each: bool,
    #[serde(default)]
    hw: Vec<String>,
    /// Windows' own encoder on the processor, for a PC whose graphics card has none.
    #[serde(default)]
    alt: Vec<String>,
    #[serde(default)]
    sw: Vec<String>,
    duration: Option<f64>,
}

fn media_job(
    files: &[Src],
    inputs: Vec<(String, Result<File, Error>)>,
    dir: &Path,
    opts: &serde_json::Value,
    cancel: &AtomicBool,
    on_progress: &Channel<Progress>,
) -> Result<JobResult, Error> {
    let o: MediaOpts =
        serde_json::from_value(opts.clone()).map_err(|e| Error::Engine(e.to_string()))?;
    for a in o
        .args
        .iter()
        .chain(&o.hw)
        .chain(&o.alt)
        .chain(&o.sw)
        .chain([&o.out])
    {
        let b = a.as_bytes();
        let pathlike = a.starts_with('/')
            || a.starts_with('\\')
            || (b.len() > 1 && b[1] == b':' && b[0].is_ascii_alphabetic());
        if pathlike || a.contains("://") || a.contains("..") || (a.contains('/') && a == &o.out) {
            return Err(Error::Engine(format!("argument not allowed: {a}")));
        }
    }
    let ff = engine::media::locate()?;
    let srcs = media_inputs(files, &inputs);
    let names: Vec<String> = inputs.iter().map(|(n, _)| n.clone()).collect();
    if let Some((i, (_, Err(e)))) = inputs.iter().enumerate().find(|(_, (_, f))| f.is_err()) {
        return Err(Error::User(format!("{}: {e}", names[i])));
    }
    let fds: Vec<i32> = srcs.iter().filter_map(|(fd, _)| *fd).collect();
    let input = |i: usize| engine::media::input_name(srcs[i].0, &srcs[i].1);
    let units: Vec<Vec<usize>> = if o.each {
        (0..inputs.len()).map(|i| vec![i]).collect()
    } else {
        vec![(0..inputs.len()).collect()]
    };
    let n = units.len();
    let mut seen = HashSet::new();
    let mut out = JobResult {
        outputs: vec![],
        errors: vec![],
        text: None,
    };
    let mut notes = Vec::new();
    for (u, unit) in units.iter().enumerate() {
        let first = unit.first().copied().unwrap_or(0);
        let name = archive::unique_name(
            &o.out.replace(
                "{stem}",
                stem(names.get(first).map_or("media", |s| s.as_str())),
            ),
            &mut seen,
        );
        let target = dir.join(&name);
        let fill = |v: &[String]| -> Vec<String> {
            let mut a = Vec::new();
            for x in &o.args {
                if x == "{v}" {
                    a.extend(v.iter().cloned());
                    continue;
                }
                let mut x = x
                    .replace("{in}", &input(first))
                    .replace("{out}", &target.to_string_lossy());
                for (k, &i) in unit.iter().enumerate().rev() {
                    x = x.replace(&format!("{{in{k}}}"), &input(i));
                }
                a.push(x);
            }
            a
        };
        let duration = o.duration.unwrap_or_else(|| {
            engine::media::probe(&ff, &input(first), &fds)
                .map(|p| engine::media::duration(&p))
                .unwrap_or(0.0)
        });
        let tick = |t: f64| {
            // An index past the list moves only the bar; the file is marked when it is really done.
            let _ = on_progress.send(Progress {
                index: usize::MAX,
                done: ((u as f64 + t) * 1000.0) as usize,
                total: n * 1000,
                error: None,
            });
        };
        let uses_v = o.args.iter().any(|a| a == "{v}");
        let own = cfg!(any(target_os = "android", windows)) && uses_v;
        let mut tries = vec![("software", &o.sw)];
        if own && !o.alt.is_empty() {
            tries.insert(0, ("system", &o.alt));
        }
        if own && !o.hw.is_empty() {
            tries.insert(0, ("hardware", &o.hw));
        }
        let mut tries = tries.into_iter();
        let (mut used, v) = tries.next().unwrap_or(("software", &o.sw));
        let mut r = engine::media::run(&ff, &fill(v), &fds, duration, cancel, &tick);
        for (name, v) in tries {
            if !matches!(r, Err(Error::User(_))) {
                break;
            }
            let _ = std::fs::remove_file(&target);
            r = engine::media::run(&ff, &fill(v), &fds, duration, cancel, &tick);
            used = name;
        }
        let encoder = uses_v.then_some(used);
        let log = match r {
            Ok(log) => log,
            Err(e) => {
                // Nothing half-written is left behind, for a cancel or a failure.
                for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
                    if !out
                        .outputs
                        .iter()
                        .any(|o: &OutFile| Path::new(&o.path) == e.path())
                    {
                        let _ = std::fs::remove_file(e.path());
                    }
                }
                if matches!(e, Error::Cancelled) || !o.each {
                    return Err(e);
                }
                out.errors.push((first, e.to_string()));
                let _ = on_progress.send(Progress {
                    index: first,
                    done: (u + 1) * 1000,
                    total: n * 1000,
                    error: Some(e.to_string()),
                });
                continue;
            }
        };
        let mut made_now: Vec<PathBuf> = if name.contains('%') {
            std::fs::read_dir(dir)?
                .flatten()
                .map(|e| e.path())
                .filter(|p| {
                    !out.outputs
                        .iter()
                        .any(|o: &OutFile| Path::new(&o.path) == p)
                })
                .collect()
        } else {
            // Analysis runs (-f null) make no file.
            vec![target.clone()]
                .into_iter()
                .filter(|p| p.exists())
                .collect()
        };
        made_now.sort();
        for p in made_now {
            let size = std::fs::metadata(&p)?.len();
            let file = p
                .file_name()
                .map(|f| f.to_string_lossy().into_owned())
                .unwrap_or_default();
            out.outputs.push(OutFile {
                index: first,
                mime: mime_of(&file).into(),
                path: p.to_string_lossy().into(),
                name: file,
                size,
            });
        }
        let tail: String = log
            .chars()
            .rev()
            .take(6000)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect();
        notes.push(serde_json::json!({ "encoder": encoder, "log": tail }));
        let _ = on_progress.send(Progress {
            index: first,
            done: (u + 1) * 1000,
            total: n * 1000,
            error: None,
        });
    }
    out.text = Some(serde_json::Value::Array(notes).to_string());
    Ok(out)
}

#[cfg(test)]
mod body_tests {
    use super::body_bytes;
    use tauri::ipc::InvokeBody;

    #[test]
    fn bytes_arrive_raw_as_base64_or_as_a_number_list() {
        assert_eq!(
            &*body_bytes(&InvokeBody::Raw(vec![1, 2, 255])).unwrap(),
            &[1, 2, 255]
        );
        let b64 = InvokeBody::Json(serde_json::json!({ "b64": "AQL/" }));
        assert_eq!(&*body_bytes(&b64).unwrap(), &[1, 2, 255]);
        let list = InvokeBody::Json(serde_json::json!([1, 2, 255]));
        assert_eq!(&*body_bytes(&list).unwrap(), &[1, 2, 255]);
        assert!(body_bytes(&InvokeBody::Json(serde_json::json!([1, 256]))).is_err());
        assert!(body_bytes(&InvokeBody::Raw(vec![])).is_err());
        assert!(body_bytes(&InvokeBody::Json(serde_json::json!({}))).is_err());
    }
}
