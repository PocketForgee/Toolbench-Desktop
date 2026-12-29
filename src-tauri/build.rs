// Puts the pinned PDFium library (tools/fetch-pdfium.mjs) and FFmpeg into win-bin, where the installer takes them from.
use std::path::PathBuf;

const PDFIUM: &str = "8179";
/// Bundled by tauri.windows.conf.json: tauri_build copies these next to the exe, the installer beside the app.
const WIN_BIN: &str = "win-bin";

fn main() {
    let target = std::env::var("TARGET").unwrap_or_default();
    let home = std::env::var("PDFIUM_HOME").unwrap_or_else(|_| "D:/dev/pdfium".into());
    let root = PathBuf::from(&home).join(PDFIUM);
    println!("cargo:rerun-if-env-changed=PDFIUM_HOME");
    if target.contains("windows") {
        let src = root.join("win-x64/bin/pdfium.dll");
        println!("cargo:rerun-if-changed={}", src.display());
        if !src.exists() {
            panic!(
                "PDFium {PDFIUM} is missing at {}. Run: node tools/fetch-pdfium.mjs",
                src.display()
            );
        }
        std::fs::create_dir_all(WIN_BIN).expect("making the library folder");
        std::fs::copy(&src, PathBuf::from(WIN_BIN).join("pdfium.dll")).expect("copying PDFium");
        media();
    }
    let windows =
        tauri_build::WindowsAttributes::new().app_manifest(include_str!("windows/app.manifest"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("running the Tauri build script");
}

/// The LGPL FFmpeg build (third_party/ffmpeg/build-windows.sh): the two programs and their DLLs.
fn media() {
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
