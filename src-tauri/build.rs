// Puts the pinned PDFium library (tools/fetch-pdfium.mjs) where the app loads it from: jniLibs for Android
// (packed into the APK next to our own library), win-bin on Windows.
use std::path::PathBuf;

const PDFIUM: &str = "8179";
/// Bundled by tauri.windows.conf.json: tauri_build copies these next to the exe, the installer beside the app.
const WIN_BIN: &str = "win-bin";

fn main() {
    let target = std::env::var("TARGET").unwrap_or_default();
    let home = std::env::var("PDFIUM_HOME").unwrap_or_else(|_| "D:/dev/pdfium".into());
    let root = PathBuf::from(&home).join(PDFIUM);
    println!("cargo:rerun-if-env-changed=PDFIUM_HOME");
    let (src, dest) = if target.starts_with("aarch64-linux-android") {
        (
            root.join("android-arm64/lib/libpdfium.so"),
            Some(PathBuf::from(
                "gen/android/app/src/main/jniLibs/arm64-v8a/libpdfium.so",
            )),
        )
    } else if target.starts_with("x86_64-linux-android") {
        (
            root.join("android-x64/lib/libpdfium.so"),
            Some(PathBuf::from(
                "gen/android/app/src/main/jniLibs/x86_64/libpdfium.so",
            )),
        )
    } else if target.contains("windows") {
        (
            root.join("win-x64/bin/pdfium.dll"),
            Some(PathBuf::from(WIN_BIN).join("pdfium.dll")),
        )
    } else {
        (PathBuf::new(), None)
    };
    if let Some(dest) = dest {
        println!("cargo:rerun-if-changed={}", src.display());
        if !src.exists() {
            panic!(
                "PDFium {PDFIUM} is missing at {}. Run: node tools/fetch-pdfium.mjs",
                src.display()
            );
        }
        if let Some(dir) = dest.parent() {
            std::fs::create_dir_all(dir).expect("making the library folder");
        }
        std::fs::copy(&src, &dest).expect("copying PDFium");
    }
    media(&target);
    let windows =
        tauri_build::WindowsAttributes::new().app_manifest(include_str!("windows/app.manifest"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("running the Tauri build script");
}

/// The LGPL FFmpeg build (third_party/ffmpeg/build-android.sh): its shared libraries, plus the ffmpeg and ffprobe
/// programs renamed lib*.so so Android packs and extracts them beside ours (engine::media runs them from there).
fn media(target: &str) {
    if target.contains("windows") {
        return media_windows();
    }
    if !target.starts_with("aarch64-linux-android") {
        return;
    }
    let home = std::env::var("MEDIA_HOME").unwrap_or_else(|_| "D:/dev/media/out/arm64".into());
    println!("cargo:rerun-if-env-changed=MEDIA_HOME");
    let root = PathBuf::from(&home);
    let dest = PathBuf::from("gen/android/app/src/main/jniLibs/arm64-v8a");
    std::fs::create_dir_all(&dest).expect("making the library folder");
    let libs = [
        "avutil",
        "avcodec",
        "avformat",
        "avfilter",
        "swscale",
        "swresample",
    ];
    let files = libs
        .iter()
        .map(|l| (root.join(format!("lib/lib{l}.so")), format!("lib{l}.so")))
        .chain([
            (root.join("bin/ffmpeg"), "libffmpeg.so".to_string()),
            (root.join("bin/ffprobe"), "libffprobe.so".to_string()),
        ]);
    for (src, name) in files {
        println!("cargo:rerun-if-changed={}", src.display());
        if !src.exists() {
            panic!(
                "FFmpeg is missing at {}. Run third_party/ffmpeg/build-android.sh in MSYS2.",
                src.display()
            );
        }
        std::fs::copy(&src, dest.join(name)).expect("copying FFmpeg");
    }
}

/// The Windows build of the same (third_party/ffmpeg/build-windows.sh): the two programs and their DLLs.
fn media_windows() {
    let home =
        std::env::var("MEDIA_HOME_WIN").unwrap_or_else(|_| "D:/dev/media/out/win-x64".into());
    println!("cargo:rerun-if-env-changed=MEDIA_HOME_WIN");
    let bin = PathBuf::from(&home).join("bin");
    println!("cargo:rerun-if-changed={}", bin.display());
    let mut copied = 0;
    for e in std::fs::read_dir(&bin).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if name.ends_with(".dll") || name == "ffmpeg.exe" || name == "ffprobe.exe" {
            std::fs::copy(e.path(), PathBuf::from(WIN_BIN).join(&name)).expect("copying FFmpeg");
            copied += 1;
        }
    }
    // Two programs and avutil, avcodec, avformat, avfilter, swscale and swresample.
    if copied < 8 {
        panic!(
            "FFmpeg is missing at {}. Run third_party/ffmpeg/build-windows.sh in MSYS2.",
            bin.display()
        );
    }
}
