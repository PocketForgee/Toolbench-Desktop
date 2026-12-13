// Puts the pinned PDFium library (tools/fetch-pdfium.mjs) where the app loads it from: jniLibs for Android
// (packed into the APK next to our own library), next to the exe on Windows.
use std::path::PathBuf;

const PDFIUM: &str = "8179";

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
        // OUT_DIR is target/<profile>/build/<pkg>/out: the exe is three levels up.
        let exe_dir = PathBuf::from(std::env::var("OUT_DIR").unwrap())
            .ancestors()
            .nth(3)
            .map(PathBuf::from);
        (
            root.join("win-x64/bin/pdfium.dll"),
            exe_dir.map(|d| d.join("pdfium.dll")),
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
    tauri_build::build()
}
