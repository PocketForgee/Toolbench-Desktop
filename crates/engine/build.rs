// The UnRAR C++ code (RAR extraction) uses the registry and CryptoAPI on Windows; its own build doesn't link them.
// (Android's C++ runtime is linked by third_party/unrar_sys/build.rs.)
fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rustc-link-lib=advapi32");
    }
}
