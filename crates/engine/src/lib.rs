//! Heavy tool work (image, pdf, media, archive, crypto, data, fs, db).
//! Pure Rust with no Tauri dependency, so `cargo test -p engine` runs anywhere.

pub mod archive;
pub mod data;
pub mod db;
pub mod doc;
pub mod exifdate;
pub mod files;
pub mod font;
pub mod formats;
pub mod frame;
pub mod fsx;
pub mod image;
pub mod info;
pub mod layout;
pub mod media;
pub mod meta;
pub mod ops;
mod ops2;
pub mod pdf;
pub mod pdfc;
pub mod pdfe;
pub mod pdfin;
pub mod pdfm;
pub mod pdfw;
pub mod pdfx;
pub mod stamp;
pub mod stego;
pub mod trace;
pub mod unpack;
pub mod vault;
pub mod wifi;

/// A failed tool run. `User` messages are shown as written; `Engine` ones are bugs, shown with a plain lead-in.
#[derive(Debug)]
pub enum Error {
    User(String),
    Engine(String),
    Cancelled,
    Io(std::io::Error),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Error::User(m) => f.write_str(m),
            Error::Engine(m) => write!(f, "Something went wrong: {m}"),
            Error::Cancelled => f.write_str("Cancelled"),
            Error::Io(e) => write!(f, "The file couldn't be read or written ({e})."),
        }
    }
}

impl std::error::Error for Error {}

impl From<std::io::Error> for Error {
    fn from(e: std::io::Error) -> Self {
        Error::Io(e)
    }
}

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
