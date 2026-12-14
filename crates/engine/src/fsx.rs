//! Folder tools for the Windows app. One walk gives the size tree, the largest files and the empty folders;
//! a move plan sorts files into folders and is undone by the same moves reversed; two folders compare by
//! size and time, or by content. Symlinks and junctions are never followed, and nothing is overwritten.

use crate::Error;
use serde::{Deserialize, Serialize};
use std::cmp::Reverse;
use std::collections::{BTreeMap, BinaryHeap, HashSet};
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::UNIX_EPOCH;

/// Shared with the UI while a walk runs: files seen so far, and the stop flag.
#[derive(Default)]
pub struct Flags {
    pub cancel: AtomicBool,
    pub seen: AtomicU64,
}

impl Flags {
    pub fn reset(&self) {
        self.cancel.store(false, Ordering::Relaxed);
        self.seen.store(0, Ordering::Relaxed);
    }
    fn tick(&self) -> Result<(), Error> {
        self.seen.fetch_add(1, Ordering::Relaxed);
        if self.cancel.load(Ordering::Relaxed) {
            return Err(Error::Cancelled);
        }
        Ok(())
    }
}

#[derive(Serialize, Debug)]
pub struct Dir {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub files: u64,
    /// Size of the files directly in this folder.
    pub own: u64,
    /// Size of the subfolders too small to list.
    pub more: u64,
    pub kids: Vec<Dir>,
}

#[derive(Serialize, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Hit {
    pub size: u64,
    pub path: String,
    pub modified: i64,
}

#[derive(Serialize, Debug)]
pub struct Scan {
    pub root: Dir,
    pub largest: Vec<Hit>,
    /// Folders with no files anywhere inside; only the top-most of a nested empty run.
    pub empty: Vec<String>,
    pub skipped: u64,
}

const LARGEST: usize = 500;
const DEPTH: usize = 8;

fn mtime(m: &fs::Metadata) -> i64 {
    m.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs() as i64)
}

struct Walk<'a> {
    flags: &'a Flags,
    largest: BinaryHeap<Reverse<Hit>>,
    empty: Vec<PathBuf>,
    skipped: u64,
}

impl Walk<'_> {
    /// The folder's tree, and whether it holds no files at all.
    fn dir(&mut self, p: &Path) -> Result<(Dir, bool), Error> {
        let mut d = Dir {
            name: p
                .file_name()
                .map_or_else(|| p.display().to_string(), |n| n.to_string_lossy().into()),
            path: p.display().to_string(),
            size: 0,
            files: 0,
            own: 0,
            more: 0,
            kids: vec![],
        };
        let Ok(rd) = fs::read_dir(p) else {
            self.skipped += 1;
            return Ok((d, false));
        };
        let mut empty = true;
        for e in rd {
            self.flags.tick()?;
            let Ok(e) = e else {
                self.skipped += 1;
                empty = false;
                continue;
            };
            let Ok(ft) = e.file_type() else {
                self.skipped += 1;
                empty = false;
                continue;
            };
            if ft.is_symlink() {
                empty = false;
            } else if ft.is_dir() {
                let (k, k_empty) = self.dir(&e.path())?;
                if k_empty {
                    self.empty.push(e.path());
                } else {
                    empty = false;
                }
                d.size += k.size;
                d.files += k.files;
                d.kids.push(k);
            } else {
                empty = false;
                let Ok(m) = e.metadata() else {
                    self.skipped += 1;
                    continue;
                };
                let size = m.len();
                d.size += size;
                d.own += size;
                d.files += 1;
                let small = self.largest.len() >= LARGEST
                    && self.largest.peek().is_some_and(|x| x.0.size >= size);
                if !small {
                    self.largest.push(Reverse(Hit {
                        size,
                        path: e.path().display().to_string(),
                        modified: mtime(&m),
                    }));
                    if self.largest.len() > LARGEST {
                        self.largest.pop();
                    }
                }
            }
        }
        Ok((d, empty))
    }
}

/// Keeps folders of at least `min` bytes down to DEPTH levels; the rest add to their parent's `more`.
fn prune(d: &mut Dir, min: u64, depth: usize) {
    let kids = std::mem::take(&mut d.kids);
    for mut k in kids {
        if depth >= DEPTH || k.size < min {
            d.more += k.size;
        } else {
            prune(&mut k, min, depth + 1);
            d.kids.push(k);
        }
    }
    d.kids.sort_by_key(|k| Reverse(k.size));
}

pub fn scan(root: &Path, flags: &Flags) -> Result<Scan, Error> {
    if !root.is_dir() {
        return Err(Error::User("That folder doesn't exist any more.".into()));
    }
    let mut w = Walk {
        flags,
        largest: BinaryHeap::new(),
        empty: vec![],
        skipped: 0,
    };
    let (mut d, _) = w.dir(root)?;
    let min = (d.size / 1000).max(1);
    prune(&mut d, min, 1);
    // A run of nested empty folders is reported once, at its top.
    let set: HashSet<&Path> = w.empty.iter().map(PathBuf::as_path).collect();
    let mut empty: Vec<String> = w
        .empty
        .iter()
        .filter(|p| !p.parent().is_some_and(|q| set.contains(q)))
        .map(|p| p.display().to_string())
        .collect();
    empty.sort();
    let mut largest: Vec<Hit> = w.largest.into_iter().map(|r| r.0).collect();
    largest.sort_by(|a, b| b.cmp(a));
    Ok(Scan {
        root: d,
        largest,
        empty,
        skipped: w.skipped,
    })
}

/// Removes empty folders (and the empty folders inside them). `remove_dir` refuses a folder that has
/// gained a file since the scan, so nothing with content can go. Returns how many were removed.
pub fn remove_empty(paths: &[String]) -> Result<usize, Error> {
    fn rm(p: &Path) -> bool {
        if let Ok(rd) = fs::read_dir(p) {
            for e in rd.flatten() {
                if e.file_type().is_ok_and(|t| t.is_dir() && !t.is_symlink()) {
                    rm(&e.path());
                }
            }
        }
        fs::remove_dir(p).is_ok()
    }
    Ok(paths.iter().filter(|p| rm(Path::new(p))).count())
}

// ---------- moves ----------

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
pub struct Move {
    pub from: String,
    pub to: String,
}

#[derive(Serialize, Debug, Default)]
pub struct Moved {
    pub done: Vec<Move>,
    pub failed: Vec<(Move, String)>,
    /// Folders the moves created, so an undo can remove them again once they're empty.
    pub made: Vec<String>,
}

const KINDS: &[(&str, &[&str])] = &[
    (
        "Images",
        &[
            "jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "bmp", "tif", "tiff", "svg",
            "avif", "raw", "cr2", "nef", "arw", "dng", "ico",
        ],
    ),
    (
        "Videos",
        &[
            "mp4", "mkv", "mov", "avi", "webm", "wmv", "m4v", "3gp", "flv", "mpg", "mpeg",
        ],
    ),
    (
        "Music",
        &[
            "mp3", "wav", "flac", "m4a", "aac", "ogg", "opus", "wma", "mid", "midi",
        ],
    ),
    (
        "Documents",
        &[
            "pdf", "doc", "docx", "odt", "rtf", "txt", "md", "epub", "pages", "tex",
        ],
    ),
    (
        "Spreadsheets",
        &["xls", "xlsx", "ods", "csv", "tsv", "numbers"],
    ),
    ("Presentations", &["ppt", "pptx", "odp", "key"]),
    (
        "Archives",
        &["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "zst", "iso"],
    ),
    (
        "Programs",
        &["exe", "msi", "apk", "msix", "appx", "bat", "cmd", "ps1"],
    ),
    (
        "Code",
        &[
            "js", "ts", "py", "rs", "java", "c", "cpp", "h", "cs", "go", "html", "css", "json",
            "xml", "yaml", "yml", "sql", "sh",
        ],
    ),
    ("Fonts", &["ttf", "otf", "woff", "woff2"]),
];

fn ext(p: &Path) -> String {
    p.extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

pub fn kind_of(p: &Path) -> &'static str {
    let e = ext(p);
    KINDS
        .iter()
        .find(|(_, xs)| xs.contains(&e.as_str()))
        .map_or("Other", |k| k.0)
}

fn ymd(secs: i64) -> (i64, i64, i64) {
    crate::exifdate::civil(secs.div_euclid(86_400))
}

/// Files directly in `dir`, each to a subfolder: "type" (Images, Videos…), "ext" (PDF, JPG…) or
/// "month" (2026-12, by last change). Hidden and system-looking files stay where they are.
pub fn plan_sort(dir: &Path, by: &str) -> Result<Vec<Move>, Error> {
    let mut out = vec![];
    for e in fs::read_dir(dir)?.flatten() {
        let Ok(ft) = e.file_type() else { continue };
        let name = e.file_name().to_string_lossy().to_string();
        if !ft.is_file()
            || name.starts_with('.')
            || name.eq_ignore_ascii_case("desktop.ini")
            || name.eq_ignore_ascii_case("thumbs.db")
        {
            continue;
        }
        let p = e.path();
        let folder = match by {
            "ext" => {
                let x = ext(&p).to_uppercase();
                if x.is_empty() {
                    "No extension".to_string()
                } else {
                    x
                }
            }
            "month" => {
                let (y, m, _) = ymd(e.metadata().map(|m| mtime(&m)).unwrap_or(0));
                format!("{y}-{m:02}")
            }
            _ => kind_of(&p).to_string(),
        };
        out.push(Move {
            from: p.display().to_string(),
            to: dir.join(folder).join(&name).display().to_string(),
        });
    }
    out.sort_by(|a, b| a.to.cmp(&b.to));
    Ok(out)
}

const PHOTO: &[&str] = &[
    "jpg", "jpeg", "png", "webp", "tif", "tiff", "heic", "heif", "dng", "cr2", "nef", "arw", "gif",
];
const VIDEO: &[&str] = &["mp4", "mov", "m4v", "3gp", "mkv", "avi", "webm"];

/// The day a photo was taken (EXIF), else the day the file last changed. `true` when it came from EXIF.
pub fn photo_day(p: &Path) -> (i64, i64, i64, bool) {
    let mut head = Vec::with_capacity(256 * 1024);
    if let Ok(f) = fs::File::open(p) {
        let _ = f.take(256 * 1024).read_to_end(&mut head);
    }
    if let Some((y, m, d)) = crate::stamp::exif_date(&head) {
        return (y.into(), m.into(), d.into(), true);
    }
    let (y, m, d) = ymd(fs::metadata(p).map(|m| mtime(&m)).unwrap_or(0));
    (y, m, d, false)
}

/// Photos and videos in `dir` (and its subfolders when `deep`) into date folders under `dir`:
/// "year/month" gives 2026/2026-12, "month" gives 2026-12, "day" gives 2026/2026-12-13.
pub fn plan_photos(
    dir: &Path,
    deep: bool,
    layout: &str,
    flags: &Flags,
) -> Result<(Vec<Move>, usize), Error> {
    fn list(d: &Path, deep: bool, flags: &Flags, out: &mut Vec<PathBuf>) -> Result<(), Error> {
        for e in fs::read_dir(d)?.flatten() {
            flags.tick()?;
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_dir() && deep && !ft.is_symlink() {
                list(&e.path(), deep, flags, out)?;
            } else if ft.is_file() {
                let x = ext(&e.path());
                if PHOTO.contains(&x.as_str()) || VIDEO.contains(&x.as_str()) {
                    out.push(e.path());
                }
            }
        }
        Ok(())
    }
    let mut files = vec![];
    list(dir, deep, flags, &mut files)?;
    let mut out = vec![];
    let mut from_exif = 0;
    for p in files {
        let (y, m, d, exif) = photo_day(&p);
        from_exif += usize::from(exif);
        let sub = match layout {
            "month" => PathBuf::from(format!("{y}-{m:02}")),
            "day" => Path::new(&y.to_string()).join(format!("{y}-{m:02}-{d:02}")),
            _ => Path::new(&y.to_string()).join(format!("{y}-{m:02}")),
        };
        let to = dir.join(sub).join(p.file_name().unwrap_or_default());
        if to != p {
            out.push(Move {
                from: p.display().to_string(),
                to: to.display().to_string(),
            });
        }
    }
    out.sort_by(|a, b| a.to.cmp(&b.to));
    Ok((out, from_exif))
}

/// True when `p` is `root` or inside it, written plainly (no `..`).
fn inside(root: &Path, p: &Path) -> bool {
    p.starts_with(root) && !p.components().any(|c| matches!(c, Component::ParentDir))
}

/// "name.ext", or "name (2).ext" and up when that is taken.
fn free(p: &Path) -> PathBuf {
    if !p.exists() {
        return p.to_path_buf();
    }
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let x = p
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    (2..)
        .map(|n| p.with_file_name(format!("{stem} ({n}){x}")))
        .find(|q| !q.exists())
        .unwrap_or_else(|| p.to_path_buf())
}

/// Runs the moves inside `root`. A taken name gets " (2)"; nothing is overwritten. Moves that point
/// outside `root` are refused.
pub fn apply(root: &Path, moves: &[Move]) -> Moved {
    let mut r = Moved::default();
    for mv in moves {
        let (from, to) = (Path::new(&mv.from), Path::new(&mv.to));
        if !inside(root, from) || !inside(root, to) {
            r.failed
                .push((mv.clone(), "outside the chosen folder".into()));
            continue;
        }
        if let Some(parent) = to.parent() {
            let mut missing = vec![];
            let mut q = parent;
            while !q.exists() && inside(root, q) {
                missing.push(q.display().to_string());
                match q.parent() {
                    Some(x) => q = x,
                    None => break,
                }
            }
            if let Err(e) = fs::create_dir_all(parent) {
                r.failed.push((mv.clone(), e.to_string()));
                continue;
            }
            r.made.extend(missing.into_iter().rev());
        }
        let dest = free(to);
        match fs::rename(from, &dest) {
            Ok(()) => r.done.push(Move {
                from: mv.from.clone(),
                to: dest.display().to_string(),
            }),
            Err(e) => r.failed.push((mv.clone(), e.to_string())),
        }
    }
    r
}

/// Puts moved files back, then removes the folders the moves made if they are empty again.
pub fn undo(root: &Path, done: &[Move], made: &[String]) -> Moved {
    let back: Vec<Move> = done
        .iter()
        .rev()
        .map(|m| Move {
            from: m.to.clone(),
            to: m.from.clone(),
        })
        .collect();
    let r = apply(root, &back);
    for d in made.iter().rev() {
        let _ = fs::remove_dir(d);
    }
    r
}

// ---------- compare ----------

#[derive(Serialize, Debug, Default)]
pub struct Changed {
    pub path: String,
    pub a: u64,
    pub b: u64,
    pub a_time: i64,
    pub b_time: i64,
}

#[derive(Serialize, Debug, Default)]
pub struct Diff {
    /// Relative paths; a folder missing on the other side is listed once, ending in "/".
    pub only_a: Vec<String>,
    pub only_b: Vec<String>,
    pub changed: Vec<Changed>,
    pub same: u64,
    pub skipped: u64,
}

fn files(
    root: &Path,
    flags: &Flags,
    skipped: &mut u64,
) -> Result<BTreeMap<String, (u64, i64)>, Error> {
    let mut out = BTreeMap::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(rd) = fs::read_dir(&d) else {
            *skipped += 1;
            continue;
        };
        for e in rd.flatten() {
            flags.tick()?;
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_symlink() {
                continue;
            }
            if ft.is_dir() {
                stack.push(e.path());
            } else if let Ok(m) = e.metadata() {
                let rel = e
                    .path()
                    .strip_prefix(root)
                    .unwrap_or(&e.path())
                    .to_string_lossy()
                    .replace('\\', "/");
                out.insert(rel, (m.len(), mtime(&m)));
            }
        }
    }
    Ok(out)
}

fn same_bytes(a: &Path, b: &Path, flags: &Flags) -> Result<bool, Error> {
    let (mut fa, mut fb) = (fs::File::open(a)?, fs::File::open(b)?);
    let (mut x, mut y) = (vec![0u8; 1 << 16], vec![0u8; 1 << 16]);
    loop {
        if flags.cancel.load(Ordering::Relaxed) {
            return Err(Error::Cancelled);
        }
        let n = fa.read(&mut x)?;
        if n == 0 {
            return Ok(fb.read(&mut y[..1])? == 0);
        }
        fb.read_exact(&mut y[..n])?;
        if x[..n] != y[..n] {
            return Ok(false);
        }
    }
}

/// Lists missing folders once instead of every file in them.
fn collapse(only: Vec<String>, other: &Path) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for rel in only {
        let parts: Vec<&str> = rel.split('/').collect();
        let top = (1..parts.len())
            .map(|i| parts[..i].join("/"))
            .find(|d| !other.join(d).exists());
        let item = top.map_or(rel.clone(), |d| format!("{d}/"));
        if out.last() != Some(&item) {
            out.push(item);
        }
    }
    out
}

/// Same size and a modified time within 2 s (FAT keeps even seconds) counts as the same file, unless
/// `content` asks for a byte-by-byte check of every same-size pair.
pub fn compare(a: &Path, b: &Path, content: bool, flags: &Flags) -> Result<Diff, Error> {
    for p in [a, b] {
        if !p.is_dir() {
            return Err(Error::User(format!("{} isn't a folder.", p.display())));
        }
    }
    let mut d = Diff::default();
    let fa = files(a, flags, &mut d.skipped)?;
    let fb = files(b, flags, &mut d.skipped)?;
    let mut only_a = vec![];
    for (rel, &(sa, ta)) in &fa {
        let Some(&(sb, tb)) = fb.get(rel) else {
            only_a.push(rel.clone());
            continue;
        };
        let same = sa == sb
            && if content {
                same_bytes(&a.join(rel), &b.join(rel), flags)?
            } else {
                (ta - tb).abs() <= 2
            };
        if same {
            d.same += 1;
        } else {
            d.changed.push(Changed {
                path: rel.clone(),
                a: sa,
                b: sb,
                a_time: ta,
                b_time: tb,
            });
        }
    }
    let only_b = fb
        .keys()
        .filter(|k| !fa.contains_key(*k))
        .cloned()
        .collect();
    d.only_a = collapse(only_a, b);
    d.only_b = collapse(only_b, a);
    Ok(d)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("utk-fsx-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn scan_sort_undo_compare() {
        let f = Flags::default();
        let d = tmp("a");
        fs::create_dir_all(d.join("sub/deep")).unwrap();
        fs::create_dir_all(d.join("void/inner")).unwrap();
        fs::write(d.join("a.jpg"), vec![0; 3000]).unwrap();
        fs::write(d.join("b.pdf"), vec![0; 100]).unwrap();
        fs::write(d.join("sub/deep/c.txt"), b"hi").unwrap();

        let s = scan(&d, &f).unwrap();
        assert_eq!(s.root.size, 3102);
        assert_eq!(s.root.files, 3);
        assert_eq!(s.largest[0].size, 3000);
        assert_eq!(s.empty, vec![d.join("void").display().to_string()]);
        assert_eq!(remove_empty(&s.empty).unwrap(), 1);
        assert!(!d.join("void").exists());

        let plan = plan_sort(&d, "type").unwrap();
        assert_eq!(plan.len(), 2);
        assert!(
            plan.iter()
                .any(|m| m.to.ends_with("Images\\a.jpg") || m.to.ends_with("Images/a.jpg"))
        );
        fs::create_dir_all(d.join("Documents")).unwrap();
        fs::write(d.join("Documents/b.pdf"), b"taken").unwrap();
        let r = apply(&d, &plan);
        assert_eq!(r.done.len(), 2);
        assert!(
            d.join("Documents/b (2).pdf").exists(),
            "a taken name is not overwritten"
        );
        assert_eq!(fs::read(d.join("Documents/b.pdf")).unwrap(), b"taken");
        let outside = apply(
            &d,
            &[Move {
                from: d.join("x").display().to_string(),
                to: "C:/x".into(),
            }],
        );
        assert_eq!(outside.failed.len(), 1);
        let back = undo(&d, &r.done, &r.made);
        assert_eq!(back.done.len(), 2);
        assert!(d.join("a.jpg").exists() && d.join("b.pdf").exists());
        assert!(
            !d.join("Images").exists(),
            "the folder the sort made is gone again"
        );

        let e = tmp("b");
        fs::create_dir_all(e.join("sub/deep")).unwrap();
        fs::write(e.join("a.jpg"), vec![1; 3000]).unwrap();
        fs::write(e.join("new.txt"), b"x").unwrap();
        let c = compare(&d, &e, true, &f).unwrap();
        assert_eq!(c.changed.len(), 1);
        assert_eq!(c.only_a, ["Documents/", "b.pdf", "sub/deep/c.txt"]);
        assert_eq!(c.only_b, vec!["new.txt"]);
        let _ = fs::remove_dir_all(&d);
        let _ = fs::remove_dir_all(&e);
    }
}
