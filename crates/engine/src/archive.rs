//! ZIP creation. Files already compressed (photos, video, archives) are stored as is; the rest are deflated.

use std::collections::HashSet;
use std::io::{Read, Seek, Write};

use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::Error;

const STORED_EXTS: &[&str] = &[
    "jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif", "mp4", "mov", "webm", "mkv",
    "mp3", "m4a", "aac", "ogg", "opus", "flac", "zip", "7z", "rar", "gz", "tgz", "xz", "zst",
    "bz2", "docx", "xlsx", "pptx", "epub", "apk",
];

/// A name that is safe inside a ZIP and unique within it: "a.jpg", "a (2).jpg", ...
pub fn unique_name(name: &str, seen: &mut HashSet<String>) -> String {
    // No folders and no characters Windows can't extract.
    let base: String = name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(name)
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let base = if base.trim().is_empty() || base == "." || base == ".." {
        "file".to_string()
    } else {
        base
    };
    let (stem, ext) = match base.rfind('.') {
        Some(i) if i > 0 => (&base[..i], &base[i..]),
        _ => (base.as_str(), ""),
    };
    let mut n = 1;
    let mut out = base.clone();
    while !seen.insert(out.to_lowercase()) {
        n += 1;
        out = format!("{stem} ({n}){ext}");
    }
    out
}

fn method_for(name: &str) -> CompressionMethod {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if STORED_EXTS.contains(&ext.as_str()) {
        CompressionMethod::Stored
    } else {
        CompressionMethod::Deflated
    }
}

/// Writes one ZIP from `(name, reader)` pairs. `step` is called after each file and returns false to cancel.
pub fn zip_files<W: Write + Seek, R: Read>(
    out: W,
    files: impl IntoIterator<Item = Result<(String, R), Error>>,
    password: Option<&str>,
    mut step: impl FnMut(usize) -> bool,
) -> Result<W, Error> {
    let mut zip = ZipWriter::new(out);
    let mut seen = HashSet::new();
    for (i, f) in files.into_iter().enumerate() {
        let (name, mut reader) = f?;
        let name = unique_name(&name, &mut seen);
        let opts = SimpleFileOptions::default()
            .compression_method(method_for(&name))
            .large_file(false);
        // AES-256 (WinZip AE-2): 7-Zip, WinRAR, macOS Archive Utility (recent) and most phone apps open it.
        let opts = match password {
            Some(p) if !p.is_empty() => opts.with_aes_encryption(zip::AesMode::Aes256, p),
            _ => opts,
        };
        zip.start_file(name, opts)
            .map_err(|e| Error::Engine(e.to_string()))?;
        std::io::copy(&mut reader, &mut zip)?;
        if !step(i) {
            return Err(Error::Cancelled);
        }
    }
    zip.finish().map_err(|e| Error::Engine(e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn names_are_unique_and_safe() {
        let mut s = HashSet::new();
        assert_eq!(unique_name("a.jpg", &mut s), "a.jpg");
        assert_eq!(unique_name("A.JPG", &mut s), "A (2).JPG");
        assert_eq!(unique_name("../../etc/a.jpg", &mut s), "a (3).jpg");
        assert_eq!(unique_name("x:y?.txt", &mut s), "x_y_.txt");
        assert_eq!(unique_name("", &mut s), "file");
        assert_eq!(unique_name(".env", &mut s), ".env");
    }

    #[test]
    fn zip_round_trips_and_stores_photos() {
        let files = vec![
            Ok((
                "notes.txt".to_string(),
                Cursor::new(b"hello hello hello hello".to_vec()),
            )),
            Ok((
                "photo.jpg".to_string(),
                Cursor::new(vec![0xFF, 0xD8, 1, 2, 3]),
            )),
            Ok(("notes.txt".to_string(), Cursor::new(b"second".to_vec()))),
        ];
        let out = zip_files(Cursor::new(Vec::new()), files, None, |_| true)
            .unwrap()
            .into_inner();
        let mut z = zip::ZipArchive::new(Cursor::new(out)).unwrap();
        assert_eq!(z.len(), 3);
        let mut s = String::new();
        z.by_name("notes (2).txt")
            .unwrap()
            .read_to_string(&mut s)
            .unwrap();
        assert_eq!(s, "second");
        assert_eq!(
            z.by_name("photo.jpg").unwrap().compression(),
            CompressionMethod::Stored
        );
        assert_eq!(
            z.by_name("notes.txt").unwrap().compression(),
            CompressionMethod::Deflated
        );
    }

    #[test]
    fn cancel_stops_the_zip() {
        let files = vec![Ok(("a.txt".to_string(), Cursor::new(vec![1u8])))];
        assert!(matches!(
            zip_files(Cursor::new(Vec::new()), files, None, |_| false),
            Err(Error::Cancelled)
        ));
    }
}
