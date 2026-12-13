// The unrar C++ library (RAR extraction) needs a few system libraries its own build doesn't name.
fn main() {
    match std::env::var("CARGO_CFG_TARGET_OS").as_deref() {
        // Registry and CryptoAPI calls.
        Ok("windows") => println!("cargo:rustc-link-lib=advapi32"),
        // The C++ standard library, linked in statically (Rust doesn't bring one).
        Ok("android") => {
            println!("cargo:rustc-link-lib=static=c++_static");
            println!("cargo:rustc-link-lib=static=c++abi");
        }
        _ => {}
    }
}
