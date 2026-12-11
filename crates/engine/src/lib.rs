//! Heavy tool work (image, pdf, media, archive, crypto, data, fs, db).
//! Pure Rust with no Tauri dependency, so `cargo test -p engine` runs anywhere.

/// Engine version, shown in the app so a build can be matched to its engine.
pub fn version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg(test)]
mod tests {
    #[test]
    fn version_is_semver() {
        let v = super::version();
        let parts: Vec<&str> = v.split('.').collect();
        assert_eq!(parts.len(), 3, "{v}");
        assert!(parts.iter().all(|p| p.parse::<u32>().is_ok()), "{v}");
    }
}
