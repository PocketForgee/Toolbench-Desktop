//! The Windows half of the bridge: the same commands ToolkitPlugin.kt answers on a phone, so the TypeScript side
//! is one code path. A file's `uri` is its path, and only paths the user picked, dropped, opened with the app or
//! chose to save to can be opened. A "descriptor" is a number standing for a file held open here until Rust takes it.

use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard};

use serde::Serialize;
use tauri::{Manager, Runtime, WebviewWindow};

type R<T> = Result<T, String>;

#[derive(Debug, Clone, Serialize)]
pub struct Picked {
    pub uri: String,
    pub name: String,
    pub size: u64,
}

#[derive(Default)]
struct Files {
    /// Paths the page may open, and whether it may write to them.
    granted: HashMap<PathBuf, bool>,
    open: HashMap<i32, (File, PathBuf)>,
    next: i32,
    /// Files the app was opened with, until the page asks for them.
    waiting: Vec<Picked>,
    /// Folders the user chose to save in.
    chosen: HashSet<PathBuf>,
    place: Place,
    recent: Recent,
}

/// The files the user opened last, newest first, kept in a small file of the app's own. The page can list them and
/// clear them, but never add one: a path gets here only by being picked, dropped, pasted or opened with the app.
#[derive(Default)]
struct Recent {
    file: PathBuf,
    paths: Vec<PathBuf>,
}
const RECENT_MAX: usize = 60;

impl Recent {
    fn read(file: PathBuf) -> Self {
        let paths = std::fs::read(&file)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        Self { file, paths }
    }
    fn add(&mut self, new: &[PathBuf]) {
        if self.file.as_os_str().is_empty() {
            return;
        }
        // A whole folder of files at once is one job, not sixty files to come back to.
        let new: Vec<PathBuf> = new
            .iter()
            .filter(|p| p.is_file() && !p.starts_with(std::env::temp_dir()))
            .take(12)
            .cloned()
            .collect();
        if new.is_empty() {
            return;
        }
        self.paths.retain(|p| !new.contains(p));
        self.paths.splice(0..0, new);
        self.paths.truncate(RECENT_MAX);
        self.write();
    }
    /// Losing the list costs a convenience, so a failed write is let go.
    fn write(&self) {
        if let Ok(b) = serde_json::to_vec(&self.paths) {
            let _ = std::fs::write(&self.file, b);
        }
    }
}

/// Where the recent files are kept; called once, before the first file is granted.
pub fn remember_in(file: PathBuf) {
    files().recent = Recent::read(file);
}

/// Where Save puts files, as set in Settings.
#[derive(Default, Clone)]
pub enum Place {
    #[default]
    Downloads,
    /// Next to the file it was made from.
    Beside,
    Folder(PathBuf),
}

static FILES: LazyLock<Mutex<Files>> = LazyLock::new(Mutex::default);

fn files() -> MutexGuard<'static, Files> {
    FILES.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn set_place(p: Place) {
    files().place = p;
}

/// The user picked this folder to save in.
pub fn choose(dir: PathBuf) {
    files().chosen.insert(dir);
}

/// The folder, when the user picked it to save in.
pub fn chosen(dir: &str) -> R<PathBuf> {
    let d = PathBuf::from(dir);
    let ok = files().chosen.contains(&d);
    ok.then_some(d)
        .ok_or_else(|| "Choose the folder again.".into())
}

/// Allows reading these files and describes them for the page. A folder stands for the files directly in it.
pub fn grant(paths: &[PathBuf]) -> Vec<Picked> {
    const MAX: usize = 1000;
    let mut all = Vec::new();
    for p in paths {
        if p.is_dir() {
            let mut inside: Vec<PathBuf> = std::fs::read_dir(p)
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.is_file())
                .collect();
            inside.sort();
            all.extend(inside);
        } else {
            all.push(p.clone());
        }
    }
    let mut f = files();
    f.recent.add(paths);
    describe(&mut f, all.into_iter().take(MAX))
}

fn describe(f: &mut Files, paths: impl Iterator<Item = PathBuf>) -> Vec<Picked> {
    paths
        .filter_map(|p| {
            let size = std::fs::metadata(&p).ok().filter(|m| m.is_file())?.len();
            let picked = Picked {
                uri: p.to_string_lossy().into_owned(),
                name: p.file_name()?.to_string_lossy().into_owned(),
                size,
            };
            f.granted.entry(p).or_insert(false);
            Some(picked)
        })
        .collect()
}

/// Keeps files for the page's first `take_shared`.
pub fn wait(picked: Vec<Picked>) {
    files().waiting.extend(picked);
}

/// The open file behind a descriptor; it is closed when the caller drops it.
pub fn take(fd: i32) -> Option<File> {
    files().open.remove(&fd).map(|x| x.0)
}

/// Where an open descriptor's file is, for FFmpeg, which opens it by path.
pub fn path_of(fd: i32) -> Option<PathBuf> {
    files().open.get(&fd).map(|x| x.1.clone())
}

/// The path behind a uri, when the page may open it this way.
pub fn allowed(uri: &str, write: bool) -> R<PathBuf> {
    let p = PathBuf::from(uri);
    match files().granted.get(&p) {
        Some(w) if *w || !write => Ok(p),
        _ => Err("The app may only open files you picked.".into()),
    }
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> R<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub struct FileList {
    files: Vec<Picked>,
}

#[tauri::command]
pub async fn pick_files<Rt: Runtime>(
    window: WebviewWindow<Rt>,
    exts: Vec<String>,
    multiple: bool,
) -> R<FileList> {
    let paths = blocking(move || {
        let mut d = rfd::FileDialog::new().set_parent(&window);
        if !exts.is_empty() {
            d = d
                .add_filter("Files this tool takes", &exts)
                .add_filter("All files", &["*"]);
        }
        if multiple {
            d.pick_files().unwrap_or_default()
        } else {
            d.pick_file().into_iter().collect()
        }
    })
    .await?;
    Ok(FileList {
        files: grant(&paths),
    })
}

/// Recently opened files of these types (all when none are given) that are still there, and may be opened again.
#[tauri::command]
pub async fn recent_files(exts: Vec<String>, max: usize) -> R<FileList> {
    let paths = files().recent.paths.clone();
    // Looking on a drive that is asleep or gone takes a while, so the lock isn't held for it.
    let there = blocking(move || {
        paths
            .into_iter()
            .filter(|p| {
                let e = p.extension().unwrap_or_default().to_string_lossy();
                exts.is_empty() || exts.iter().any(|x| x.eq_ignore_ascii_case(&e))
            })
            .filter(|p| p.is_file())
            .take(max)
            .collect::<Vec<_>>()
    })
    .await?;
    Ok(FileList {
        files: describe(&mut files(), there.into_iter()),
    })
}

#[tauri::command]
pub fn clear_recent_files() {
    let mut f = files();
    f.recent.paths.clear();
    f.recent.write();
}

#[tauri::command]
pub fn take_shared() -> FileList {
    FileList {
        files: std::mem::take(&mut files().waiting),
    }
}

#[derive(Serialize)]
pub struct Fd {
    fd: i32,
}

#[tauri::command]
pub async fn open_fd(uri: String, mode: String) -> R<Fd> {
    let write = mode == "w";
    let p = allowed(&uri, write)?;
    let f = blocking({
        let p = p.clone();
        move || {
            if write {
                File::create(&p)
            } else {
                File::open(&p)
            }
        }
    })
    .await?
    .map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => "That file isn't there any more.".to_string(),
        std::io::ErrorKind::PermissionDenied => {
            "Windows won't open that file. It may be open in another program.".to_string()
        }
        _ => e.to_string(),
    })?;
    let mut t = files();
    t.next += 1;
    let fd = t.next;
    t.open.insert(fd, (f, p));
    Ok(Fd { fd })
}

/// A name Windows accepts: no reserved characters or device names, no trailing dot or space.
pub fn clean(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let s = s.trim_end_matches(['.', ' ']).trim_start();
    let stem = s.split('.').next().unwrap_or("").trim().to_uppercase();
    let device = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit());
    if s.is_empty() {
        "file".into()
    } else if device {
        format!("_{s}")
    } else {
        s.into()
    }
}

/// Makes an empty file named `name` in `dir`, or "name (1)" and so on when that exists.
pub fn reserve(dir: &Path, name: &str) -> std::io::Result<PathBuf> {
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => name.split_at(i),
        _ => (name, ""),
    };
    let mut n = 0;
    loop {
        let p = dir.join(if n == 0 {
            name.to_string()
        } else {
            format!("{stem} ({n}){ext}")
        });
        match File::create_new(&p) {
            Ok(_) => return Ok(p),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && n < 9999 => n += 1,
            Err(e) => return Err(e),
        }
    }
}

#[derive(Serialize)]
pub struct Uri {
    uri: Option<String>,
}

fn writable(p: PathBuf) -> Uri {
    let uri = p.to_string_lossy().into_owned();
    files().granted.insert(p, true);
    Uri { uri: Some(uri) }
}

/// "Save as". None when the user backs out.
#[tauri::command]
pub async fn create_document<Rt: Runtime>(window: WebviewWindow<Rt>, name: String) -> R<Uri> {
    let name = clean(&name);
    let picked = blocking(move || {
        let mut d = rfd::FileDialog::new()
            .set_parent(&window)
            .set_file_name(&name);
        if let Some((_, ext)) = name.rsplit_once('.') {
            d = d
                .add_filter(format!("{} file", ext.to_uppercase()), &[ext])
                .add_filter("All files", &["*"]);
        }
        d.save_file()
    })
    .await?;
    Ok(picked.map_or(Uri { uri: None }, writable))
}

/// The places to try, in order: the one set, then Downloads when it is gone or Windows doesn't allow saving there.
fn places(place: Place, beside: Option<&str>, downloads: PathBuf) -> Vec<PathBuf> {
    let first = match place {
        Place::Downloads => None,
        Place::Beside => beside
            .and_then(|b| allowed(b, false).ok())
            .and_then(|p| p.parent().map(Path::to_path_buf)),
        Place::Folder(d) => Some(d),
    };
    // Not made again when it is gone: a stick that is out would come back as a folder of the same name.
    first
        .filter(|d| d.is_dir())
        .into_iter()
        .chain([downloads])
        .collect()
}

/// Makes a file to write to where Save goes, or in `dir` when the user just chose one. `beside` is the original.
#[tauri::command]
pub async fn save_to_downloads<Rt: Runtime>(
    app: tauri::AppHandle<Rt>,
    name: String,
    folder: Option<String>,
    beside: Option<String>,
    dir: Option<String>,
) -> R<Uri> {
    let tries = match dir {
        Some(d) => vec![chosen(&d)?],
        None => {
            let downloads = app.path().download_dir().map_err(|e| e.to_string())?;
            let place = files().place.clone();
            places(place, beside.as_deref(), downloads)
        }
    };
    let p = blocking(move || {
        let mut last = Err("no folder to save in".to_string());
        for mut dir in tries {
            let base = dir.clone();
            // Folders come from inside archives: each part is cleaned, so none can climb out.
            for part in folder.iter().flat_map(|f| f.split(['/', '\\'])) {
                if !part.is_empty() && part != "." && part != ".." {
                    dir.push(clean(part));
                }
            }
            last = std::fs::create_dir_all(&dir)
                .and_then(|()| reserve(&dir, &clean(&name)))
                .map_err(|e| format!("Couldn't save in {}: {e}", base.display()));
            if last.is_ok() {
                break;
            }
        }
        last
    })
    .await??;
    Ok(writable(p))
}

// ---------- HTTP Client ----------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    status: u16,
    status_text: String,
    url: String,
    headers: HashMap<String, String>,
    body: String,
    ms: u64,
}

/// A request without the web view's CORS and CSP limits, so any API works. The reply is cut at 10 MB.
#[tauri::command]
pub async fn http(
    method: String,
    url: String,
    headers: HashMap<String, String>,
    body: Option<String>,
    timeout_ms: u64,
    follow_redirects: bool,
) -> R<Reply> {
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    const MAX: usize = 10 * 1024 * 1024;
    let started = std::time::Instant::now();
    let say = |e: reqwest::Error| {
        if e.is_timeout() {
            "The server took too long to answer.".to_string()
        } else if e.is_connect() {
            "Couldn't reach that server. Check the address and your connection.".to_string()
        } else {
            format!("The request failed: {e}")
        }
    };
    let target = reqwest::Url::parse(&url).map_err(|_| "Not a web address.".to_string())?;
    if !matches!(target.scheme(), "http" | "https") {
        return Err("Only http and https addresses work.".into());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(timeout_ms))
        .redirect(if follow_redirects {
            reqwest::redirect::Policy::limited(10)
        } else {
            reqwest::redirect::Policy::none()
        })
        .build()
        .map_err(say)?;
    let method = reqwest::Method::from_bytes(method.as_bytes())
        .map_err(|_| format!("Not a method: {method}"))?;
    let mut req = client.request(method, target);
    for (k, v) in &headers {
        req = req.header(k, v);
    }
    if let Some(b) = body {
        req = req.body(STANDARD.decode(b).map_err(|e| e.to_string())?);
    }
    let mut res = req.send().await.map_err(say)?;
    let mut got: HashMap<String, String> = HashMap::new();
    for (k, v) in res.headers() {
        let v = String::from_utf8_lossy(v.as_bytes());
        got.entry(k.to_string())
            .and_modify(|old| *old = format!("{old}, {v}"))
            .or_insert_with(|| v.into_owned());
    }
    let (status, at) = (res.status(), res.url().to_string());
    let mut bytes = Vec::new();
    while let Some(c) = res.chunk().await.map_err(say)? {
        bytes.extend_from_slice(&c[..c.len().min(MAX - bytes.len())]);
        if bytes.len() == MAX {
            break;
        }
    }
    Ok(Reply {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").into(),
        url: at,
        headers: got,
        body: STANDARD.encode(bytes),
        ms: started.elapsed().as_millis() as u64,
    })
}

// ---------- HEIC photos ----------

#[derive(Serialize)]
pub struct Converted {
    path: String,
    size: u64,
}

/// A picture Windows can decode and the engine can't (HEIC, HEIF), as JPG or PNG in the app cache.
#[tauri::command]
pub async fn convert_image<Rt: Runtime>(
    app: tauri::AppHandle<Rt>,
    uri: String,
    name: String,
    format: String,
    quality: u8,
    max_side: u32,
) -> R<Converted> {
    let from = allowed(&uri, false)?;
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("converted");
    blocking(move || {
        let (w, h, rgba) = win::decode(&from, max_side).map_err(|_| {
            "Windows can't open this HEIC photo yet. Install “HEIF Image Extensions” and “HEVC Video Extensions” from the Microsoft Store, then try again.".to_string()
        })?;
        let img = engine::ops::from_rgba(w, h, rgba).ok_or("The photo came out the wrong size.")?;
        let p: engine::ops::Pipeline = serde_json::from_value(serde_json::json!({
            "ops": [], "format": if format == "png" { "png" } else { "jpg" }, "quality": quality, "bg": "#ffffff",
        }))
        .map_err(|e| e.to_string())?;
        let out = engine::ops::finish(img, None, &p).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = reserve(&dir, &clean(&format!("{}.{}", name, out.format.ext()))).map_err(|e| e.to_string())?;
        std::fs::write(&path, &out.bytes).map_err(|e| e.to_string())?;
        Ok(Converted { path: path.to_string_lossy().into_owned(), size: out.bytes.len() as u64 })
    })
    .await?
}

// ---------- text to speech: saving the sound (the web view speaks it) ----------

#[derive(Serialize)]
pub struct Made {
    path: String,
}

#[tauri::command]
pub async fn tts_save<Rt: Runtime>(
    app: tauri::AppHandle<Rt>,
    text: String,
    voice: Option<String>,
    rate: f64,
    pitch: f64,
) -> R<Made> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("converted");
    blocking(move || {
        let wav = win::speak(&text, voice.as_deref(), rate, pitch)
            .map_err(|e| format!("Windows couldn't make the sound file: {}", e.message()))?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = reserve(&dir, "speech.wav").map_err(|e| e.to_string())?;
        std::fs::write(&path, wav).map_err(|e| e.to_string())?;
        Ok(Made {
            path: path.to_string_lossy().into_owned(),
        })
    })
    .await?
}

// ---------- Device & Battery Info ----------

/// Label and value pairs under headings, as Device & Battery Info lists them.
#[tauri::command]
pub async fn device_info() -> R<Vec<(String, Vec<(String, String)>)>> {
    blocking(win::info).await
}

mod win {
    use super::*;
    use windows::Graphics::Imaging::*;
    use windows::Media::SpeechSynthesis::SpeechSynthesizer;
    use windows::Storage::Streams::DataReader;
    use windows::Storage::{FileAccessMode, StorageFile};
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
    use windows::Win32::System::SystemInformation::{
        GetTickCount64, GlobalMemoryStatusEx, MEMORYSTATUSEX,
    };
    use windows::core::{HSTRING, Result};

    /// Pixels as RGBA, turned upright and in sRGB, no side longer than `max` (0 keeps the size).
    pub fn decode(p: &Path, max: u32) -> Result<(u32, u32, Vec<u8>)> {
        let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(p))?.join()?;
        let stream = file.OpenAsync(FileAccessMode::Read)?.join()?;
        let dec = BitmapDecoder::CreateAsync(&stream)?.join()?;
        let (w, h) = (dec.PixelWidth()?, dec.PixelHeight()?);
        let k = if max > 0 {
            (f64::from(max) / f64::from(w.max(h))).min(1.0)
        } else {
            1.0
        };
        let side = |v: u32| ((f64::from(v) * k).round() as u32).max(1);
        let (sw, sh) = (side(w), side(h));
        let t = BitmapTransform::new()?;
        t.SetScaledWidth(sw)?;
        t.SetScaledHeight(sh)?;
        t.SetInterpolationMode(BitmapInterpolationMode::Fant)?;
        let px = dec
            .GetPixelDataTransformedAsync(
                BitmapPixelFormat::Rgba8,
                BitmapAlphaMode::Straight,
                &t,
                ExifOrientationMode::RespectExifOrientation,
                ColorManagementMode::ColorManageToSRgb,
            )?
            .join()?
            .DetachPixelData()?;
        let turned = dec.OrientedPixelWidth()? != w;
        let (ow, oh) = if turned { (sh, sw) } else { (sw, sh) };
        Ok((ow, oh, px.to_vec()))
    }

    pub fn speak(text: &str, voice: Option<&str>, rate: f64, pitch: f64) -> Result<Vec<u8>> {
        let s = SpeechSynthesizer::new()?;
        if let Some(want) = voice {
            // The web view says "Microsoft Zira - English (United States)", Windows "Microsoft Zira".
            for v in SpeechSynthesizer::AllVoices()? {
                if want.starts_with(&v.DisplayName()?.to_string()) {
                    s.SetVoice(&v)?;
                    break;
                }
            }
        }
        let o = s.Options()?;
        o.SetSpeakingRate(rate.clamp(0.5, 6.0))?;
        o.SetAudioPitch(pitch.clamp(0.0, 2.0))?;
        let stream = s
            .SynthesizeTextToStreamAsync(&HSTRING::from(text))?
            .join()?;
        let size = stream.Size()? as u32;
        let r = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
        r.LoadAsync(size)?.join()?;
        let mut out = vec![0u8; size as usize];
        r.ReadBytes(&mut out)?;
        Ok(out)
    }

    fn reg(key: &str, value: &str) -> Option<String> {
        let mut buf = [0u16; 256];
        let mut len = std::mem::size_of_val(&buf) as u32;
        // SAFETY: `len` is the buffer's size in bytes; Windows ends the string within it or fails.
        unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &HSTRING::from(key),
                &HSTRING::from(value),
                RRF_RT_REG_SZ,
                None,
                Some(buf.as_mut_ptr().cast()),
                Some(&mut len),
            )
        }
        .ok()
        .ok()?;
        let end = buf.iter().position(|c| *c == 0).unwrap_or(buf.len());
        Some(String::from_utf16_lossy(&buf[..end]).trim().to_string()).filter(|s| !s.is_empty())
    }

    pub fn info() -> Vec<(String, Vec<(String, String)>)> {
        let gb = |b: u64| format!("{:.1} GB", b as f64 / f64::from(1 << 30));
        let mut pc = Vec::new();
        let mut add = |k: &str, v: Option<String>| pc.extend(v.map(|v| (k.to_string(), v)));
        const BIOS: &str = r"HARDWARE\DESCRIPTION\System\BIOS";
        const NT: &str = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
        add("Maker", reg(BIOS, "SystemManufacturer"));
        add("Model", reg(BIOS, "SystemProductName"));
        let build = reg(NT, "CurrentBuild").unwrap_or_default();
        // The registry still says "Windows 10" on Windows 11; the build number tells them apart.
        let v11 = build.parse::<u32>().is_ok_and(|b| b >= 22000);
        add(
            "Windows",
            reg(NT, "ProductName").map(|n| {
                let n = if v11 {
                    n.replace("Windows 10", "Windows 11")
                } else {
                    n
                };
                format!(
                    "{n} {} (build {build})",
                    reg(NT, "DisplayVersion").unwrap_or_default()
                )
            }),
        );
        add(
            "Processor",
            reg(
                r"HARDWARE\DESCRIPTION\System\CentralProcessor\0",
                "ProcessorNameString",
            ),
        );
        let up = unsafe { GetTickCount64() } / 60_000;
        add(
            "Up for",
            Some(format!(
                "{} d {} h {} min",
                up / 1440,
                up / 60 % 24,
                up % 60
            )),
        );
        let mut out = vec![("PC".to_string(), pc)];

        let mut mem = Vec::new();
        let mut m = MEMORYSTATUSEX {
            dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };
        if unsafe { GlobalMemoryStatusEx(&mut m) }.is_ok() {
            mem.push((
                "RAM".into(),
                format!("{} free of {}", gb(m.ullAvailPhys), gb(m.ullTotalPhys)),
            ));
        }
        for d in b'A'..=b'Z' {
            let root = format!("{}:\\", char::from(d));
            let (mut free, mut total) = (0, 0);
            if Path::new(&root).exists()
                && unsafe {
                    GetDiskFreeSpaceExW(
                        &HSTRING::from(&root),
                        Some(&mut free),
                        Some(&mut total),
                        None,
                    )
                }
                .is_ok()
            {
                mem.push((
                    format!("Drive {}:", char::from(d)),
                    format!("{} free of {}", gb(free), gb(total)),
                ));
            }
        }
        out.push(("Memory and storage".into(), mem));

        let mut p = SYSTEM_POWER_STATUS::default();
        // 128 = no battery, 255 = unknown.
        if unsafe { GetSystemPowerStatus(&mut p) }.is_ok()
            && p.BatteryFlag & 128 == 0
            && p.BatteryLifePercent <= 100
        {
            let mut b = vec![
                ("Charge".into(), format!("{}%", p.BatteryLifePercent)),
                (
                    "Power".into(),
                    if p.ACLineStatus == 1 {
                        "Plugged in"
                    } else {
                        "On battery"
                    }
                    .into(),
                ),
            ];
            if p.BatteryLifeTime != u32::MAX {
                let m = p.BatteryLifeTime / 60;
                b.push(("Time left".into(), format!("{} h {} min", m / 60, m % 60)));
            }
            out.push(("Battery".into(), b));
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("toolbench-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn names_windows_refuses_are_cleaned() {
        assert_eq!(clean("a/b:c?.txt"), "a_b_c_.txt");
        assert_eq!(clean("con.txt"), "_con.txt");
        assert_eq!(clean("LPT1"), "_LPT1");
        assert_eq!(clean("notes. . "), "notes");
        assert_eq!(clean(".."), "file");
        assert_eq!(clean("компас.pdf"), "компас.pdf");
    }

    #[test]
    fn a_taken_name_gets_a_number_and_nothing_is_overwritten() {
        let d = tmp("reserve");
        let a = reserve(&d, "x.txt").unwrap();
        std::fs::write(&a, "keep").unwrap();
        assert_eq!(reserve(&d, "x.txt").unwrap(), d.join("x (1).txt"));
        assert_eq!(std::fs::read_to_string(&a).unwrap(), "keep");
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn only_granted_files_open_and_a_picked_file_is_read_only() {
        let d = tmp("grant");
        let (a, b) = (d.join("a.txt"), d.join("b.txt"));
        std::fs::write(&a, "hello").unwrap();
        std::fs::write(&b, "secret").unwrap();
        let open = |p: &Path, m: &str| {
            tauri::async_runtime::block_on(open_fd(p.to_string_lossy().into(), m.into()))
        };
        let got = grant(std::slice::from_ref(&a));
        assert_eq!((got[0].name.as_str(), got[0].size), ("a.txt", 5));
        assert!(open(&b, "r").is_err());
        assert!(open(&a, "w").is_err());
        let fd = open(&a, "r").unwrap().fd;
        assert_eq!(path_of(fd), Some(a.clone()));
        assert!(take(fd).is_some() && take(fd).is_none());
        // A dropped folder stands for the files in it.
        assert_eq!(grant(std::slice::from_ref(&d)).len(), 2);
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn recent_files_are_the_users_own_newest_first_and_survive_a_restart() {
        let d = tmp("recent");
        let list = d.join("recent.json");
        // The files stand in this folder, as those in the temporary one aren't kept.
        let here = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let (a, b) = (here.join("Cargo.toml"), here.join("build.rs"));
        let mut r = Recent::read(list.clone());
        r.add(std::slice::from_ref(&a));
        r.add(std::slice::from_ref(&b));
        r.add(&[a.clone(), here.join("gone.txt"), here.clone(), list.clone()]);
        assert_eq!(r.paths, [a.clone(), b]);
        assert_eq!(Recent::read(list.clone()).paths, r.paths);
        std::fs::write(&list, "not json").unwrap();
        assert!(Recent::read(list).paths.is_empty());
        // With nowhere to keep them, nothing is remembered.
        let mut none = Recent::default();
        none.add(&[a]);
        assert!(none.paths.is_empty());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn saves_where_it_was_told_and_else_in_downloads() {
        let d = tmp("place");
        let f = d.join("a.txt");
        std::fs::write(&f, "x").unwrap();
        let uri = f.to_string_lossy().into_owned();
        let down = PathBuf::from("down");
        let go = |p, b: Option<&str>| places(p, b, down.clone());
        let only = vec![down.clone()];
        assert_eq!(go(Place::Downloads, Some(&uri)), only);
        // Only next to a file the user gave.
        assert_eq!(go(Place::Beside, Some(&uri)), only);
        grant(&[f]);
        assert_eq!(go(Place::Beside, Some(&uri)), [d.clone(), down.clone()]);
        assert_eq!(go(Place::Beside, None), only);
        assert_eq!(go(Place::Folder(d.join("gone")), None), only);
        assert_eq!(
            go(Place::Folder(d.clone()), None),
            [d.clone(), down.clone()]
        );
        assert!(chosen(&d.to_string_lossy()).is_err());
        choose(d.clone());
        assert!(chosen(&d.to_string_lossy()).is_ok());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn tells_about_this_pc() {
        let i = win::info();
        assert!(i[0].1.iter().any(|(k, _)| k == "Windows"), "{i:?}");
        assert!(i[1].1.len() >= 2, "{i:?}");
    }

    #[test]
    fn saves_speech_as_wav() {
        // A Windows without any voice (some servers) can't; that is an error, not a crash.
        if let Ok(w) = win::speak("one two", None, 1.0, 1.0) {
            assert_eq!(&w[..4], b"RIFF");
        }
    }
}
