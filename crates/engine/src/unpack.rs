//! Opening archives people receive: ZIP (with ZipCrypto or AES passwords), 7z, RAR (extract only), TAR,
//! TAR.GZ/TGZ, TAR.ZST, and single .gz/.zst files. Entries stream to disk one at a time.
//! Two guards: a path that would land outside the output folder ("zip slip") stops the whole archive, and
//! output is capped (by size and by expansion ratio) so a small "zip bomb" can't fill the phone.

use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use crate::Error;

/// Never write more than this, whatever the archive claims.
pub const MAX_TOTAL: u64 = 20 << 30;
/// Output bigger than this must also stay under RATIO × the archive size.
const RATIO_FLOOR: u64 = 1 << 30;
const RATIO: u64 = 250;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Zip,
    SevenZ,
    Rar,
    Tar,
    TarGz,
    TarZst,
    Gz,
    Zst,
}

/// The kind of archive, from its first bytes (and the name, to tell .tar.gz from a plain .gz).
pub fn kind(name: &str, head: &[u8]) -> Option<Kind> {
    let lower = name.to_ascii_lowercase();
    if head.starts_with(b"PK\x03\x04")
        || head.starts_with(b"PK\x05\x06")
        || head.starts_with(b"PK\x07\x08")
    {
        Some(Kind::Zip)
    } else if head.starts_with(b"7z\xBC\xAF\x27\x1C") {
        Some(Kind::SevenZ)
    } else if head.starts_with(b"Rar!\x1A\x07") {
        Some(Kind::Rar)
    } else if head.starts_with(&[0x1F, 0x8B]) {
        Some(if lower.ends_with(".tar.gz") || lower.ends_with(".tgz") {
            Kind::TarGz
        } else {
            Kind::Gz
        })
    } else if head.starts_with(&[0x28, 0xB5, 0x2F, 0xFD]) {
        Some(if lower.ends_with(".tar.zst") || lower.ends_with(".tzst") {
            Kind::TarZst
        } else {
            Kind::Zst
        })
    } else if head.len() > 262 && &head[257..262] == b"ustar" {
        Some(Kind::Tar)
    } else {
        None
    }
}

/// A relative path that stays inside the output folder, or None: no "..", no root, no drive letter.
pub fn safe_path(name: &str) -> Option<PathBuf> {
    let name = name.replace('\\', "/");
    if name.starts_with('/')
        || name.contains('\0')
        || (name.len() > 1 && name.as_bytes()[1] == b':')
    {
        return None;
    }
    let mut out = PathBuf::new();
    for part in Path::new(&name).components() {
        match part {
            Component::Normal(p) => {
                let s = p.to_string_lossy();
                // Characters Windows and Android file names can't hold become _.
                let clean: String = s
                    .chars()
                    .map(|c| {
                        if c.is_control() || "<>:\"|?*".contains(c) {
                            '_'
                        } else {
                            c
                        }
                    })
                    .collect();
                if clean.trim().is_empty() {
                    continue;
                }
                out.push(clean);
            }
            Component::CurDir => {}
            _ => return None,
        }
    }
    (out.components().count() > 0).then_some(out)
}

/// One entry of a listing.
#[derive(Debug, serde::Serialize)]
pub struct Entry {
    pub path: String,
    pub size: u64,
    pub packed: u64,
    pub dir: bool,
    pub encrypted: bool,
}

/// What was written: (path relative to the output folder with "/", absolute path, size).
pub type Written = Vec<(String, PathBuf, u64)>;

fn user<T>(m: impl Into<String>) -> Result<T, Error> {
    Err(Error::User(m.into()))
}

/// Counts bytes written across all entries and stops at the caps.
struct Budget<'a> {
    left: u64,
    cancel: &'a AtomicBool,
}
impl Budget<'_> {
    fn new(archive_size: u64, cancel: &AtomicBool) -> Budget<'_> {
        let by_ratio = archive_size.saturating_mul(RATIO).max(RATIO_FLOOR);
        Budget {
            left: MAX_TOTAL.min(by_ratio),
            cancel,
        }
    }
    fn copy(&mut self, r: &mut dyn Read, w: &mut dyn Write) -> Result<u64, Error> {
        let mut buf = vec![0u8; 256 * 1024];
        let mut n = 0u64;
        loop {
            if self.cancel.load(Ordering::Relaxed) {
                return Err(Error::Cancelled);
            }
            let k = r.read(&mut buf).map_err(read_err)?;
            if k == 0 {
                return Ok(n);
            }
            if k as u64 > self.left {
                return user(
                    "This archive unpacks to far more than its size (a \"zip bomb\") or more than 20 GB, so it was stopped.",
                );
            }
            self.left -= k as u64;
            w.write_all(&buf[..k])?;
            n += k as u64;
        }
    }
}

fn read_err(e: std::io::Error) -> Error {
    let m = e.to_string();
    if m.contains("password") || m.contains("Password") {
        Error::User("The password is wrong.".into())
    } else if e.kind() == std::io::ErrorKind::InvalidData
        || e.kind() == std::io::ErrorKind::UnexpectedEof
    {
        Error::User(format!("The archive is damaged or incomplete ({m})."))
    } else {
        Error::Io(e)
    }
}

/// Writes one entry under `root`, creating folders; the caller has checked the path.
fn write_entry(
    root: &Path,
    rel: &Path,
    r: &mut dyn Read,
    budget: &mut Budget,
    out: &mut Written,
) -> Result<(), Error> {
    let path = root.join(rel);
    if let Some(p) = path.parent() {
        std::fs::create_dir_all(p)?;
    }
    let mut w = BufWriter::with_capacity(256 * 1024, File::create(&path)?);
    let n = budget.copy(r, &mut w)?;
    w.flush()?;
    out.push((rel.to_string_lossy().replace('\\', "/"), path, n));
    Ok(())
}

fn unsafe_entry<T>(name: &str) -> Result<T, Error> {
    user(format!(
        "This archive tries to write outside its folder ({name}), a trick used by harmful archives. Nothing was extracted."
    ))
}

fn zip_err(e: zip::result::ZipError) -> Error {
    match e {
        zip::result::ZipError::InvalidPassword => Error::User("The password is wrong.".into()),
        zip::result::ZipError::UnsupportedArchive(m) if m.contains("assword") => {
            Error::User("This ZIP is locked with a password. Enter it and try again.".into())
        }
        zip::result::ZipError::UnsupportedArchive(m) => Error::User(format!(
            "This ZIP uses a feature that isn't supported ({m})."
        )),
        zip::result::ZipError::Io(e) => read_err(e),
        e => Error::User(format!("This ZIP is damaged ({e}).")),
    }
}

fn sz_err(e: sevenz_rust2::Error) -> Error {
    use sevenz_rust2::Error as E;
    match e {
        E::PasswordRequired => {
            Error::User("This 7z is locked with a password. Enter it and try again.".into())
        }
        E::MaybeBadPassword(_) => Error::User("The password is wrong.".into()),
        E::Io(e, _) => read_err(e),
        E::UnsupportedCompressionMethod(m) => Error::User(format!(
            "This 7z uses a compression method that isn't supported ({m})."
        )),
        e => Error::User(format!("This 7z is damaged or not supported ({e}).")),
    }
}

/// Lists an archive without extracting it.
/// `scratch` is a folder for a RAR copy when the file can't be opened by path.
pub fn list(
    name: &str,
    f: File,
    password: Option<&str>,
    scratch: &Path,
) -> Result<Vec<Entry>, Error> {
    let mut f = f;
    let mut head = vec![0u8; 512];
    let n = f.read(&mut head)?;
    head.truncate(n);
    f.seek(SeekFrom::Start(0))?;
    let Some(k) = kind(name, &head) else {
        return user(
            "This isn't an archive this tool opens: ZIP, 7z, RAR, TAR, TAR.GZ, TAR.ZST, GZ or ZST.",
        );
    };
    let mut out = Vec::new();
    match k {
        Kind::Zip => {
            let mut z = zip::ZipArchive::new(BufReader::new(f)).map_err(zip_err)?;
            for i in 0..z.len() {
                let e = z.by_index_raw(i).map_err(zip_err)?;
                out.push(Entry {
                    path: e.name().map_err(zip_err)?.into_owned(),
                    size: e.size(),
                    packed: e.compressed_size(),
                    dir: e.is_dir(),
                    encrypted: e.encrypted(),
                });
            }
        }
        Kind::SevenZ => {
            let pw = password
                .map(sevenz_rust2::Password::new)
                .unwrap_or_else(sevenz_rust2::Password::empty);
            let r = sevenz_rust2::ArchiveReader::new(BufReader::new(f), pw).map_err(sz_err)?;
            for e in &r.archive().files {
                out.push(Entry {
                    path: e.name.clone(),
                    size: e.size,
                    packed: e.compressed_size,
                    dir: e.is_directory,
                    encrypted: false,
                });
            }
        }
        Kind::Rar => {
            let (tmp, copied) = rar_source(&mut f, &scratch.join("list.rar"))?;
            let res = (|| {
                let a = match password {
                    Some(p) => unrar::Archive::with_password(&tmp, p),
                    None => unrar::Archive::new(&tmp),
                };
                let it = a.open_for_listing().map_err(rar_err)?;
                for h in it {
                    let h = h.map_err(rar_err)?;
                    out.push(Entry {
                        path: h.filename.to_string_lossy().replace('\\', "/"),
                        size: h.unpacked_size,
                        packed: 0,
                        dir: h.is_directory(),
                        encrypted: h.is_encrypted(),
                    });
                }
                Ok::<_, Error>(())
            })();
            if copied {
                let _ = std::fs::remove_file(&tmp);
            }
            res?;
        }
        Kind::Tar | Kind::TarGz | Kind::TarZst => {
            let r: Box<dyn Read> = match k {
                Kind::TarGz => Box::new(flate2::read::MultiGzDecoder::new(BufReader::new(f))),
                Kind::TarZst => Box::new(zst(f)?),
                _ => Box::new(BufReader::new(f)),
            };
            let mut t = tar::Archive::new(r);
            for e in t.entries().map_err(read_err)? {
                let e = e.map_err(read_err)?;
                let path = e.path().map_err(read_err)?.to_string_lossy().into_owned();
                let ty = e.header().entry_type();
                out.push(Entry {
                    path,
                    size: e.size(),
                    packed: 0,
                    dir: ty.is_dir(),
                    encrypted: false,
                });
            }
        }
        Kind::Gz | Kind::Zst => {
            let size = f.metadata().map(|m| m.len()).unwrap_or(0);
            out.push(Entry {
                path: single_name(name),
                size: 0,
                packed: size,
                dir: false,
                encrypted: false,
            });
        }
    }
    Ok(out)
}

fn zst(
    f: File,
) -> Result<
    ruzstd::decoding::StreamingDecoder<BufReader<File>, ruzstd::decoding::FrameDecoder>,
    Error,
> {
    ruzstd::decoding::StreamingDecoder::new(BufReader::new(f))
        .map_err(|e| Error::User(format!("This .zst file is damaged ({e}).")))
}

fn single_name(name: &str) -> String {
    let lower = name.to_ascii_lowercase();
    for e in [".gz", ".zst", ".gzip"] {
        if lower.ends_with(e) && name.len() > e.len() {
            return name[..name.len() - e.len()].to_string();
        }
    }
    format!("{name}.out")
}

fn rar_err(e: unrar::error::UnrarError) -> Error {
    use unrar::error::Code;
    match e.code {
        Code::MissingPassword => {
            Error::User("This RAR is locked with a password. Enter it and try again.".into())
        }
        Code::BadPassword => Error::User("The password is wrong.".into()),
        Code::BadArchive | Code::UnknownFormat => {
            Error::User("This RAR is damaged or isn't a RAR archive.".into())
        }
        Code::EOpen => Error::User(
            "This RAR is part of a set (.part1.rar…); only single-file RARs can be opened.".into(),
        ),
        Code::BadData => Error::User("The archive is damaged, or the password is wrong.".into()),
        _ => Error::User(format!("This RAR can't be extracted ({e}).")),
    }
}

/// Extracts every file into `root` (made by the caller), checking all paths first.
pub fn extract(
    name: &str,
    mut f: File,
    password: Option<&str>,
    root: &Path,
    cancel: &AtomicBool,
) -> Result<Written, Error> {
    let size = f.metadata().map(|m| m.len()).unwrap_or(0);
    let mut head = vec![0u8; 512];
    let n = f.read(&mut head)?;
    head.truncate(n);
    f.seek(SeekFrom::Start(0))?;
    let Some(k) = kind(name, &head) else {
        return user(
            "This isn't an archive this tool opens: ZIP, 7z, RAR, TAR, TAR.GZ, TAR.ZST, GZ or ZST.",
        );
    };
    let mut budget = Budget::new(size, cancel);
    let mut out = Written::new();
    match k {
        Kind::Zip => {
            let mut z = zip::ZipArchive::new(BufReader::new(f)).map_err(zip_err)?;
            let mut declared = 0u64;
            for i in 0..z.len() {
                let e = z.by_index_raw(i).map_err(zip_err)?;
                let nm = e.name().map_err(zip_err)?.into_owned();
                if safe_path(&nm).is_none() && !nm.trim_matches('/').is_empty() {
                    return unsafe_entry(&nm);
                }
                declared = declared.saturating_add(e.size());
            }
            if declared > budget.left {
                return user(
                    "This archive unpacks to far more than its size (a \"zip bomb\") or more than 20 GB, so it wasn't extracted.",
                );
            }
            for i in 0..z.len() {
                let mut e = match password {
                    Some(p) if !p.is_empty() => z.by_index_decrypt(i, p.as_bytes()),
                    _ => z.by_index(i),
                }
                .map_err(zip_err)?;
                if e.is_dir() || e.is_symlink() {
                    continue;
                }
                let Some(rel) = safe_path(&e.name().map_err(zip_err)?) else {
                    continue;
                };
                write_entry(root, &rel, &mut e, &mut budget, &mut out)?;
            }
        }
        Kind::SevenZ => {
            let pw = password
                .map(sevenz_rust2::Password::new)
                .unwrap_or_else(sevenz_rust2::Password::empty);
            let mut r = sevenz_rust2::ArchiveReader::new(BufReader::new(f), pw).map_err(sz_err)?;
            let mut declared = 0u64;
            for e in &r.archive().files {
                if safe_path(&e.name).is_none() && !e.name.trim_matches('/').is_empty() {
                    return unsafe_entry(&e.name);
                }
                declared = declared.saturating_add(e.size);
            }
            if declared > budget.left {
                return user(
                    "This archive unpacks to far more than its size (a \"zip bomb\") or more than 20 GB, so it wasn't extracted.",
                );
            }
            let mut failed: Option<Error> = None;
            r.for_each_entries(|e, rd| {
                if e.is_directory || !e.has_stream {
                    if !e.is_directory
                        && let Some(rel) = safe_path(&e.name)
                        && let Err(x) =
                            write_entry(root, &rel, &mut std::io::empty(), &mut budget, &mut out)
                    {
                        failed = Some(x);
                        return Ok(false);
                    }
                    return Ok(true);
                }
                let Some(rel) = safe_path(&e.name) else {
                    return Ok(true);
                };
                match write_entry(root, &rel, rd, &mut budget, &mut out) {
                    Ok(()) => Ok(true),
                    Err(x) => {
                        failed = Some(x);
                        Ok(false)
                    }
                }
            })
            .map_err(sz_err)?;
            if let Some(e) = failed {
                return Err(e);
            }
        }
        Kind::Rar => {
            let (tmp, copied) = rar_source(&mut f, &root.with_extension("rar-in"))?;
            let res = rar_extract(&tmp, password, root, &mut budget, &mut out);
            if copied {
                let _ = std::fs::remove_file(&tmp);
            }
            res?;
        }
        Kind::Tar | Kind::TarGz | Kind::TarZst => {
            let r: Box<dyn Read> = match k {
                Kind::TarGz => Box::new(flate2::read::MultiGzDecoder::new(BufReader::new(f))),
                Kind::TarZst => Box::new(zst(f)?),
                _ => Box::new(BufReader::new(f)),
            };
            let mut t = tar::Archive::new(r);
            for e in t.entries().map_err(read_err)? {
                let mut e = e.map_err(read_err)?;
                let raw = e.path().map_err(read_err)?.to_string_lossy().into_owned();
                let ty = e.header().entry_type();
                if ty.is_dir()
                    || ty.is_symlink()
                    || ty.is_hard_link()
                    || !(ty.is_file() || ty == tar::EntryType::Continuous)
                {
                    if safe_path(&raw).is_none()
                        && !raw.trim_matches('/').is_empty()
                        && !ty.is_pax_global_extensions()
                    {
                        return unsafe_entry(&raw);
                    }
                    continue;
                }
                let Some(rel) = safe_path(&raw) else {
                    return unsafe_entry(&raw);
                };
                write_entry(root, &rel, &mut e, &mut budget, &mut out)?;
            }
        }
        Kind::Gz => {
            let rel = safe_path(&single_name(name)).unwrap_or_else(|| PathBuf::from("file"));
            let mut d = flate2::read::MultiGzDecoder::new(BufReader::new(f));
            write_entry(root, &rel, &mut d, &mut budget, &mut out)?;
        }
        Kind::Zst => {
            let rel = safe_path(&single_name(name)).unwrap_or_else(|| PathBuf::from("file"));
            let mut d = zst(f)?;
            write_entry(root, &rel, &mut d, &mut budget, &mut out)?;
        }
    }
    if out.is_empty() {
        return user("This archive has no files in it.");
    }
    Ok(out)
}

/// unrar opens archives by path. A regular file's descriptor has one under /proc when it can be reopened there
/// (not for shared storage, where Android denies it); anything else is copied to `copy`.
fn rar_source(f: &mut File, copy: &Path) -> Result<(PathBuf, bool), Error> {
    #[cfg(any(target_os = "linux", target_os = "android"))]
    if f.metadata().is_ok_and(|m| m.is_file()) {
        use std::os::fd::AsRawFd;
        let p = PathBuf::from(format!("/proc/self/fd/{}", f.as_raw_fd()));
        if File::open(&p).is_ok() {
            return Ok((p, false));
        }
    }
    f.seek(SeekFrom::Start(0))?;
    std::io::copy(f, &mut File::create(copy)?)?;
    Ok((copy.to_path_buf(), true))
}

fn rar_extract(
    src: &Path,
    password: Option<&str>,
    root: &Path,
    budget: &mut Budget,
    out: &mut Written,
) -> Result<(), Error> {
    // List first: check every path, and the declared size against the budget.
    let listing = match password {
        Some(p) => unrar::Archive::with_password(&src, p),
        None => unrar::Archive::new(&src),
    }
    .open_for_listing()
    .map_err(rar_err)?;
    let mut declared = 0u64;
    for h in listing {
        let h = h.map_err(rar_err)?;
        let name = h.filename.to_string_lossy().into_owned();
        if safe_path(&name).is_none() {
            return unsafe_entry(&name);
        }
        declared = declared.saturating_add(h.unpacked_size);
    }
    if declared > budget.left {
        return user(
            "This archive unpacks to far more than its size (a \"zip bomb\") or more than 20 GB, so it wasn't extracted.",
        );
    }
    let mut cur = match password {
        Some(p) => unrar::Archive::with_password(&src, p),
        None => unrar::Archive::new(&src),
    }
    .open_for_processing()
    .map_err(rar_err)?;
    while let Some(h) = cur.read_header().map_err(rar_err)? {
        if budget.cancel.load(Ordering::Relaxed) {
            return Err(Error::Cancelled);
        }
        let e = h.entry();
        let name = e.filename.to_string_lossy().into_owned();
        if e.is_directory() {
            cur = h.skip().map_err(rar_err)?;
            continue;
        }
        let Some(rel) = safe_path(&name) else {
            return unsafe_entry(&name);
        };
        let size = e.unpacked_size;
        let path = root.join(&rel);
        if let Some(p) = path.parent() {
            std::fs::create_dir_all(p)?;
        }
        budget.left = budget.left.saturating_sub(size);
        cur = h.extract_to(&path).map_err(rar_err)?;
        let real = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        out.push((rel.to_string_lossy().replace('\\', "/"), path, real));
    }
    Ok(())
}

/// Files → one .tar.gz.
pub fn tar_gz<W: Write>(
    w: W,
    files: Vec<(String, File)>,
    cancel: &AtomicBool,
    mut tick: impl FnMut(usize),
) -> Result<W, Error> {
    let gz = flate2::write::GzEncoder::new(w, flate2::Compression::default());
    let mut t = tar::Builder::new(gz);
    let mut seen = std::collections::HashSet::new();
    for (i, (name, mut f)) in files.into_iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            return Err(Error::Cancelled);
        }
        let name = crate::archive::unique_name(&name, &mut seen);
        let size = f.metadata()?.len();
        let mut h = tar::Header::new_gnu();
        h.set_size(size);
        h.set_mode(0o644);
        h.set_mtime(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_secs()),
        );
        h.set_entry_type(tar::EntryType::Regular);
        t.append_data(&mut h, &name, &mut f).map_err(Error::Io)?;
        tick(i);
    }
    let gz = t.into_inner().map_err(Error::Io)?;
    Ok(gz.finish()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    static NO: AtomicBool = AtomicBool::new(false);

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("utk-unpack-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }
    fn file(dir: &Path, name: &str, bytes: &[u8]) -> File {
        let p = dir.join(name);
        std::fs::write(&p, bytes).unwrap();
        File::open(p).unwrap()
    }
    fn zip_of(entries: &[(&str, &[u8])], password: Option<&str>) -> Vec<u8> {
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (n, b) in entries {
            let mut o = zip::write::SimpleFileOptions::default();
            if let Some(p) = password {
                o = o.with_aes_encryption(zip::AesMode::Aes256, p);
            }
            z.start_file(*n, o).unwrap();
            z.write_all(b).unwrap();
        }
        z.finish().unwrap().into_inner()
    }

    #[test]
    fn paths_stay_inside() {
        assert_eq!(
            safe_path("a/b/c.txt"),
            Some(PathBuf::from("a").join("b").join("c.txt"))
        );
        assert_eq!(safe_path("./a//b"), Some(PathBuf::from("a").join("b")));
        assert_eq!(
            safe_path("a\\b.txt"),
            Some(PathBuf::from("a").join("b.txt"))
        );
        for bad in [
            "../x",
            "a/../../x",
            "/etc/passwd",
            "C:/Windows/x",
            "c:x",
            "\\\\server\\x",
        ] {
            assert_eq!(safe_path(bad), None, "{bad}");
        }
        assert_eq!(safe_path("we:ird?.txt"), Some(PathBuf::from("we_ird_.txt")));
    }

    #[test]
    fn zip_with_folders_and_aes_password() {
        let dir = tmp("zip");
        let bytes = zip_of(
            &[("docs/a.txt", b"hello"), ("b.bin", &[0u8, 1, 2])],
            Some("s3cret"),
        );
        let root = dir.join("out");
        std::fs::create_dir_all(&root).unwrap();
        let w = extract(
            "x.zip",
            file(&dir, "x.zip", &bytes),
            Some("s3cret"),
            &root,
            &NO,
        )
        .unwrap();
        assert_eq!(
            w.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(),
            vec!["docs/a.txt", "b.bin"]
        );
        assert_eq!(
            std::fs::read(root.join("docs").join("a.txt")).unwrap(),
            b"hello"
        );
        let wrong = extract(
            "x.zip",
            file(&dir, "x.zip", &bytes),
            Some("nope"),
            &root,
            &NO,
        );
        assert!(matches!(wrong, Err(Error::User(ref m)) if m.contains("password")));
        let none = extract("x.zip", file(&dir, "x.zip", &bytes), None, &root, &NO);
        assert!(
            matches!(none, Err(Error::User(ref m)) if m.contains("password")),
            "{none:?}"
        );
        let l = list("x.zip", file(&dir, "x.zip", &bytes), None, &dir).unwrap();
        assert!(l[0].encrypted && l[0].size == 5);
    }

    #[test]
    fn zip_slip_is_refused_and_nothing_is_written() {
        let dir = tmp("slip");
        let bytes = zip_of(&[("ok.txt", b"fine"), ("../../evil.txt", b"x")], None);
        let root = dir.join("out");
        std::fs::create_dir_all(&root).unwrap();
        let r = extract("slip.zip", file(&dir, "slip.zip", &bytes), None, &root, &NO);
        assert!(matches!(r, Err(Error::User(ref m)) if m.contains("outside")));
        assert!(!root.join("ok.txt").exists());
        assert!(!dir.parent().unwrap().join("evil.txt").exists());
        // A tar with an absolute path.
        let mut t = tar::Builder::new(Vec::new());
        let mut h = tar::Header::new_gnu();
        h.set_size(1);
        h.set_entry_type(tar::EntryType::Regular);
        h.as_gnu_mut().unwrap().name[..8].copy_from_slice(b"/abs.txt");
        h.set_cksum();
        t.append(&h, &b"x"[..]).unwrap();
        let tb = t.into_inner().unwrap();
        let r = extract("a.tar", file(&dir, "a.tar", &tb), None, &root, &NO);
        assert!(
            matches!(r, Err(Error::User(ref m)) if m.contains("outside")),
            "{r:?}"
        );
    }

    #[test]
    fn zip_bomb_is_refused() {
        let dir = tmp("bomb");
        // 1.5 GB of zeros declared, about 1.5 MB on disk: over 250× and over the 1 GB floor.
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        z.start_file(
            "zeros",
            zip::write::SimpleFileOptions::default().large_file(false),
        )
        .unwrap();
        let block = vec![0u8; 1 << 20];
        for _ in 0..1536 {
            z.write_all(&block).unwrap();
        }
        let bytes = z.finish().unwrap().into_inner();
        assert!(bytes.len() < 5 << 20);
        let root = dir.join("out");
        std::fs::create_dir_all(&root).unwrap();
        let r = extract("bomb.zip", file(&dir, "bomb.zip", &bytes), None, &root, &NO);
        assert!(
            matches!(r, Err(Error::User(ref m)) if m.contains("zip bomb")),
            "{r:?}"
        );
        assert!(!root.join("zeros").exists());
    }

    #[test]
    fn tar_gz_round_trip_and_single_gz() {
        let dir = tmp("targz");
        let a = file(&dir, "a.txt", b"alpha");
        let b = file(&dir, "b.txt", b"beta beta");
        let tgz = tar_gz(
            Vec::new(),
            vec![("a.txt".into(), a), ("b.txt".into(), b)],
            &NO,
            |_| {},
        )
        .unwrap();
        let root = dir.join("out");
        std::fs::create_dir_all(&root).unwrap();
        let w = extract("x.tar.gz", file(&dir, "x.tar.gz", &tgz), None, &root, &NO).unwrap();
        assert_eq!(w.len(), 2);
        assert_eq!(std::fs::read(root.join("b.txt")).unwrap(), b"beta beta");
        let l = list("x.tgz", file(&dir, "x.tgz", &tgz), None, &dir).unwrap();
        assert_eq!((l[0].path.as_str(), l[0].size), ("a.txt", 5));
        let mut g = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        g.write_all(b"just one").unwrap();
        let gz = g.finish().unwrap();
        let w = extract(
            "notes.txt.gz",
            file(&dir, "notes.txt.gz", &gz),
            None,
            &root,
            &NO,
        )
        .unwrap();
        assert_eq!(w[0].0, "notes.txt");
    }

    #[test]
    fn seven_z_with_lzma2() {
        let dir = tmp("7z");
        let src = dir.join("in");
        std::fs::create_dir_all(src.join("sub")).unwrap();
        std::fs::write(
            src.join("sub").join("x.txt"),
            b"seven zip content ".repeat(100),
        )
        .unwrap();
        let p = dir.join("t.7z");
        sevenz_rust2::compress_to_path(&src, &p).unwrap();
        let root = dir.join("out");
        std::fs::create_dir_all(&root).unwrap();
        let w = extract("t.7z", File::open(&p).unwrap(), None, &root, &NO).unwrap();
        assert_eq!(w.len(), 1);
        assert!(w[0].0.ends_with("sub/x.txt"));
        assert_eq!(std::fs::read(&w[0].1).unwrap().len(), 1800);
    }

    #[test]
    fn not_an_archive_and_damaged() {
        let dir = tmp("bad");
        let root = dir.join("out");
        std::fs::create_dir_all(&root).unwrap();
        assert!(matches!(
            extract("a.txt", file(&dir, "a.txt", b"hello"), None, &root, &NO),
            Err(Error::User(_))
        ));
        let mut z = zip_of(&[("a.txt", b"hello hello hello")], None);
        z.truncate(z.len() / 2);
        assert!(matches!(
            extract("cut.zip", file(&dir, "cut.zip", &z), None, &root, &NO),
            Err(Error::User(_))
        ));
    }
}
