//! File tools: password encryption (AES-256-GCM with an Argon2id key, streamed in 1 MiB chunks), splitting
//! a file into parts and joining them back, and clearing author details from Office and OpenDocument files.

use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use aes_gcm::Aes256Gcm;
use aes_gcm::aead::{Aead, KeyInit, Payload};

use crate::Error;

fn user<T>(m: impl Into<String>) -> Result<T, Error> {
    Err(Error::User(m.into()))
}
fn stop(cancel: &AtomicBool) -> Result<(), Error> {
    if cancel.load(Ordering::Relaxed) {
        Err(Error::Cancelled)
    } else {
        Ok(())
    }
}

// ---------- encryption ----------
//
// Format, version 1 (all integers little-endian):
//   "UTKENC" | version 1 | kdf 1 = Argon2id | memory KiB u32 | passes u32 | lanes u8 | salt 16 | nonce prefix 7 | chunk u32
//   then chunks: AES-256-GCM of `chunk` plain bytes (the last may be shorter, even empty) + 16-byte tag.
// Each chunk's nonce is prefix | chunk number (u32, big-endian) | 1 for the last chunk else 0, so chunks can't be
// reordered, dropped or cut off without the tag failing. The header is the associated data of every chunk.

pub const MAGIC: &[u8; 6] = b"UTKENC";
const HEADER: usize = 6 + 1 + 1 + 4 + 4 + 1 + 16 + 7 + 4;
const CHUNK: u32 = 1 << 20;
pub const EXT: &str = ".utkenc";

struct Params {
    mem: u32,
    passes: u32,
    lanes: u8,
}
const DEFAULT: Params = Params {
    mem: 64 * 1024,
    passes: 3,
    lanes: 1,
};

fn key(password: &str, salt: &[u8], p: &Params) -> Result<Aes256Gcm, Error> {
    if password.is_empty() {
        return user("Enter a password.");
    }
    let params = argon2::Params::new(p.mem, p.passes, p.lanes as u32, Some(32))
        .map_err(|e| Error::User(format!("This file's settings aren't valid ({e}).")))?;
    let mut k = [0u8; 32];
    argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, &mut k)
        .map_err(|e| Error::Engine(e.to_string()))?;
    Aes256Gcm::new_from_slice(&k).map_err(|e| Error::Engine(e.to_string()))
}

fn nonce(prefix: &[u8], n: u32, last: bool) -> [u8; 12] {
    let mut v = [0u8; 12];
    v[..7].copy_from_slice(prefix);
    v[7..11].copy_from_slice(&n.to_be_bytes());
    v[11] = u8::from(last);
    v
}

fn read_full(r: &mut impl Read, buf: &mut [u8]) -> std::io::Result<usize> {
    let mut n = 0;
    while n < buf.len() {
        let k = r.read(&mut buf[n..])?;
        if k == 0 {
            break;
        }
        n += k;
    }
    Ok(n)
}

/// Encrypts `r` (of `size` bytes) into `w` with the password.
pub fn encrypt(
    mut r: impl Read,
    size: u64,
    mut w: impl Write,
    password: &str,
    cancel: &AtomicBool,
    mut tick: impl FnMut(u64),
) -> Result<(), Error> {
    let mut salt = [0u8; 16];
    let mut prefix = [0u8; 7];
    getrandom::fill(&mut salt).map_err(|e| Error::Engine(e.to_string()))?;
    getrandom::fill(&mut prefix).map_err(|e| Error::Engine(e.to_string()))?;
    let mut head = Vec::with_capacity(HEADER);
    head.extend_from_slice(MAGIC);
    head.extend_from_slice(&[1, 1]);
    head.extend_from_slice(&DEFAULT.mem.to_le_bytes());
    head.extend_from_slice(&DEFAULT.passes.to_le_bytes());
    head.push(DEFAULT.lanes);
    head.extend_from_slice(&salt);
    head.extend_from_slice(&prefix);
    head.extend_from_slice(&CHUNK.to_le_bytes());
    let cipher = key(password, &salt, &DEFAULT)?;
    w.write_all(&head)?;
    let chunks = size.div_ceil(CHUNK as u64).max(1);
    let mut buf = vec![0u8; CHUNK as usize];
    for i in 0..chunks {
        stop(cancel)?;
        let last = i + 1 == chunks;
        let want = if last {
            (size - i * CHUNK as u64) as usize
        } else {
            CHUNK as usize
        };
        let got = read_full(&mut r, &mut buf[..want])?;
        if got != want {
            return Err(Error::Engine(
                "the file got shorter while it was read".into(),
            ));
        }
        let n = nonce(&prefix, i as u32, last);
        let ct = cipher
            .encrypt(
                (&n).into(),
                Payload {
                    msg: &buf[..got],
                    aad: &head,
                },
            )
            .map_err(|e| Error::Engine(e.to_string()))?;
        w.write_all(&ct)?;
        tick((i + 1) * CHUNK as u64);
    }
    w.flush()?;
    Ok(())
}

/// Decrypts a file made by `encrypt` (of `size` bytes in all). A wrong password or any change to the file is
/// caught by the first chunk's tag; nothing is written past a chunk that fails.
pub fn decrypt(
    mut r: impl Read,
    size: u64,
    mut w: impl Write,
    password: &str,
    cancel: &AtomicBool,
    mut tick: impl FnMut(u64),
) -> Result<(), Error> {
    let mut head = [0u8; HEADER];
    if read_full(&mut r, &mut head)? < HEADER || &head[..6] != MAGIC {
        return user(
            "This file wasn't encrypted with Encrypt File (it doesn't start the way those files do).",
        );
    }
    if head[6] != 1 || head[7] != 1 {
        return user(
            "This file was made by a newer version of the app. Update the app to open it.",
        );
    }
    let u32_at = |i: usize| u32::from_le_bytes(head[i..i + 4].try_into().unwrap());
    let p = Params {
        mem: u32_at(8),
        passes: u32_at(12),
        lanes: head[16],
    };
    if p.mem > 1 << 20 || p.passes > 64 || p.lanes == 0 || p.lanes > 16 {
        return user("This file's settings aren't valid.");
    }
    let salt = &head[17..33];
    let prefix = &head[33..40];
    let chunk = u32_at(40) as u64;
    if !(1024..=64 << 20).contains(&chunk) {
        return user("This file's settings aren't valid.");
    }
    let cipher = key(password, salt, &p)?;
    let body = size.saturating_sub(HEADER as u64);
    let unit = chunk + 16;
    let chunks = body.div_ceil(unit);
    if chunks == 0 {
        return user("This file is cut off: there's nothing after its header.");
    }
    let mut buf = vec![0u8; unit as usize];
    for i in 0..chunks {
        stop(cancel)?;
        let last = i + 1 == chunks;
        let want = if last {
            (body - i * unit) as usize
        } else {
            unit as usize
        };
        if want < 16 || read_full(&mut r, &mut buf[..want])? != want {
            return user("This file is cut off or damaged.");
        }
        let n = nonce(prefix, i as u32, last);
        let pt = cipher
            .decrypt(
                (&n).into(),
                Payload {
                    msg: &buf[..want],
                    aad: &head,
                },
            )
            .map_err(|_| {
                Error::User(if i == 0 {
                    "The password is wrong, or the file has been changed.".into()
                } else {
                    "The file has been changed or damaged part way through.".into()
                })
            })?;
        w.write_all(&pt)?;
        tick((i + 1) * chunk);
    }
    w.flush()?;
    Ok(())
}

// ---------- split and join ----------

/// Splits into parts of `part` bytes named name.001, name.002…
pub fn split(
    name: &str,
    mut r: impl Read,
    size: u64,
    part: u64,
    dir: &Path,
    cancel: &AtomicBool,
) -> Result<Vec<(String, std::path::PathBuf, u64)>, Error> {
    if part < 1024 {
        return user("Parts must be at least 1 KB.");
    }
    let n = size.div_ceil(part);
    if n > 999 {
        return user("That makes over 999 parts; choose a bigger part size.");
    }
    if n < 2 {
        return user("The file is smaller than one part, so there's nothing to split.");
    }
    let base = name.rsplit(['/', '\\']).next().unwrap_or(name);
    let mut out = Vec::new();
    let mut buf = vec![0u8; 256 * 1024];
    for i in 0..n {
        stop(cancel)?;
        let file = format!("{base}.{:03}", i + 1);
        let path = dir.join(&file);
        let mut w = BufWriter::new(File::create(&path)?);
        let mut left = part.min(size - i * part);
        let len = left;
        while left > 0 {
            let take = left.min(buf.len() as u64) as usize;
            let k = r.read(&mut buf[..take])?;
            if k == 0 {
                return Err(Error::Engine(
                    "the file got shorter while it was read".into(),
                ));
            }
            w.write_all(&buf[..k])?;
            left -= k as u64;
        }
        w.flush()?;
        out.push((file, path, len));
    }
    Ok(out)
}

/// The original name and part number of "photo.zip.003" → ("photo.zip", 3).
pub fn part_of(name: &str) -> Option<(String, u32)> {
    let (stem, num) = name.rsplit_once('.')?;
    (num.len() >= 3 && num.bytes().all(|b| b.is_ascii_digit()))
        .then(|| (stem.to_string(), num.parse().ok()))?
        .1
        .map(|n| (stem.to_string(), n))
}

/// Joins parts (any order) back into one file. All must share a name and run 1, 2, 3… with none missing.
pub fn join(
    mut parts: Vec<(String, File)>,
    mut w: impl Write,
    cancel: &AtomicBool,
) -> Result<String, Error> {
    let mut keyed = Vec::new();
    for (n, f) in parts.drain(..) {
        let Some((stem, k)) = part_of(&n) else {
            return user(format!(
                "{n} isn't a part: parts end in .001, .002 and so on."
            ));
        };
        keyed.push((stem, k, f, n));
    }
    keyed.sort_by_key(|x| x.1);
    let stem = keyed[0].0.clone();
    for (i, (s, k, _, n)) in keyed.iter().enumerate() {
        if *s != stem {
            return user(format!("{n} belongs to a different file than {stem}."));
        }
        if *k != i as u32 + 1 {
            return user(format!("Part {:03} is missing.", i + 1));
        }
    }
    for (_, _, f, _) in keyed {
        stop(cancel)?;
        std::io::copy(&mut BufReader::new(f), &mut w)?;
    }
    w.flush()?;
    Ok(stem)
}

// ---------- Office metadata ----------

/// The text of the first <tag …>text</tag> (any prefix), unescaped lightly.
fn tag_text(xml: &str, tag: &str) -> Option<String> {
    let mut from = 0;
    while let Some(i) = xml[from..].find(tag) {
        let at = from + i;
        let before = xml[..at].chars().last();
        let after = xml[at + tag.len()..].chars().next();
        if matches!(before, Some('<') | Some(':'))
            && matches!(after, Some('>') | Some(' '))
            && xml[..at]
                .rfind('<')
                .is_some_and(|lt| !xml[lt..at].contains('/'))
        {
            let open_end = at + xml[at..].find('>')?;
            if xml[..open_end].ends_with('/') {
                return None;
            }
            let close = xml[open_end..].find("</")? + open_end;
            let v = xml[open_end + 1..close].trim();
            return (!v.is_empty()).then(|| {
                v.replace("&amp;", "&")
                    .replace("&lt;", "<")
                    .replace("&gt;", ">")
            });
        }
        from = at + tag.len();
    }
    None
}

/// Removes every <prefix:Tag>…</prefix:Tag> or <Tag>…</Tag> (and self-closed ones) from xml.
fn drop_tag(xml: &str, tag: &str) -> String {
    let mut s = xml.to_string();
    while let Some(start) = s.find(&format!("<{tag}")).filter(|&i| {
        matches!(
            s[i + 1 + tag.len()..].chars().next(),
            Some('>') | Some(' ') | Some('/')
        )
    }) {
        let rest = &s[start..];
        let end = if let Some(gt) = rest.find('>') {
            if rest[..gt].ends_with('/') {
                start + gt + 1
            } else if let Some(c) = rest.find(&format!("</{tag}>")) {
                start + c + tag.len() + 3
            } else {
                break;
            }
        } else {
            break;
        };
        s.replace_range(start..end, "");
    }
    s
}

const CORE: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"></cp:coreProperties>"#;
const CUSTOM: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"></Properties>"#;
const ODF_META: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2"><office:meta/></office:document-meta>"#;

/// Rewrites a .docx/.xlsx/.pptx (or .odt/.ods/.odp) without its author, editor, company, dates, edit time,
/// template, custom properties and comment authors' names. Returns the new file and what was cleared.
pub fn clean_office(name: &str, f: File) -> Result<(Vec<u8>, Vec<String>), Error> {
    let mut z = zip::ZipArchive::new(BufReader::new(f)).map_err(|_| {
        Error::User(format!(
            "{name} isn't a Word, Excel, PowerPoint or OpenDocument file."
        ))
    })?;
    let is_ooxml = z.index_for_name("[Content_Types].xml").is_some();
    let is_odf = z.index_for_name("meta.xml").is_some() || z.index_for_name("mimetype").is_some();
    if !is_ooxml && !is_odf {
        return user(format!(
            "{name} isn't a Word, Excel, PowerPoint or OpenDocument file."
        ));
    }
    let mut found = Vec::new();
    let mut w = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let deflate = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    for i in 0..z.len() {
        let entry_name = z
            .by_index_raw(i)
            .map_err(|e| Error::User(format!("{name} is damaged ({e}).")))?
            .name()
            .map_err(|e| Error::Engine(e.to_string()))?
            .into_owned();
        let read = |z: &mut zip::ZipArchive<BufReader<File>>| -> Result<String, Error> {
            let mut s = String::new();
            z.by_index(i)
                .map_err(|e| Error::User(format!("{name} is damaged ({e}).")))?
                .read_to_string(&mut s)?;
            Ok(s)
        };
        let replaced: Option<String> = match entry_name.as_str() {
            "docProps/core.xml" => {
                let x = read(&mut z)?;
                for (tag, label) in [
                    ("creator", "Author"),
                    ("lastModifiedBy", "Last edited by"),
                    ("created", "Created"),
                    ("modified", "Modified"),
                    ("lastPrinted", "Last printed"),
                    ("title", "Title"),
                    ("subject", "Subject"),
                    ("keywords", "Keywords"),
                    ("description", "Comments"),
                    ("category", "Category"),
                    ("revision", "Revision"),
                ] {
                    if let Some(v) = tag_text(&x, tag) {
                        found.push(format!("{label}: {v}"));
                    }
                }
                Some(CORE.to_string())
            }
            "docProps/app.xml" => {
                let mut x = read(&mut z)?;
                for (tag, label) in [
                    ("Company", "Company"),
                    ("Manager", "Manager"),
                    ("Template", "Template"),
                    ("TotalTime", "Editing time (minutes)"),
                    ("HyperlinkBase", "Link base"),
                ] {
                    if let Some(v) = tag_text(&x, tag) {
                        found.push(format!("{label}: {v}"));
                    }
                    x = drop_tag(&x, tag);
                }
                Some(x)
            }
            "docProps/custom.xml" => {
                let x = read(&mut z)?;
                let k = x.matches("<property ").count();
                if k > 0 {
                    found.push(format!("Custom properties: {k}"));
                }
                Some(CUSTOM.to_string())
            }
            "meta.xml" if is_odf => {
                let x = read(&mut z)?;
                for (tag, label) in [
                    ("initial-creator", "Author"),
                    ("creator", "Last edited by"),
                    ("creation-date", "Created"),
                    ("date", "Modified"),
                    ("editing-duration", "Editing time"),
                    ("editing-cycles", "Revision"),
                    ("generator", "Made with"),
                    ("title", "Title"),
                ] {
                    if let Some(v) = tag_text(&x, tag) {
                        found.push(format!("{label}: {v}"));
                    }
                }
                Some(ODF_META.to_string())
            }
            // Comment and tracked-change authors live in these parts; their names become "Author".
            n if n == "word/comments.xml"
                || n == "word/people.xml"
                || n.starts_with("ppt/commentAuthors")
                || n.starts_with("xl/comments")
                || n == "word/document.xml" =>
            {
                let x = read(&mut z)?;
                let (y, k) = anonymise_authors(&x);
                if k > 0
                    && !found
                        .iter()
                        .any(|f| f.starts_with("Comment and change authors"))
                {
                    found.push("Comment and change authors: replaced with \"Author\"".into());
                }
                Some(y)
            }
            _ => None,
        };
        match replaced {
            Some(x) => {
                w.start_file(entry_name.as_str(), deflate)
                    .map_err(|e| Error::Engine(e.to_string()))?;
                w.write_all(x.as_bytes())?;
            }
            None => {
                let raw = z
                    .by_index_raw(i)
                    .map_err(|e| Error::User(format!("{name} is damaged ({e}).")))?;
                w.raw_copy_file(raw)
                    .map_err(|e| Error::Engine(e.to_string()))?;
            }
        }
    }
    let bytes = w
        .finish()
        .map_err(|e| Error::Engine(e.to_string()))?
        .into_inner();
    Ok((bytes, found))
}

/// w:author="Ana Lima", authorId names, <p:cmAuthor name="…"> → "Author". Returns the text and how many changed.
fn anonymise_authors(xml: &str) -> (String, usize) {
    let mut s = xml.to_string();
    let mut n = 0;
    for attr in [
        "w:author=\"",
        "w:initials=\"",
        " name=\"",
        " initials=\"",
        "w15:userId=\"",
    ] {
        if attr.starts_with(' ') && !(s.contains("<p:cmAuthor") || s.contains("<w15:person")) {
            continue;
        }
        let mut from = 0;
        while let Some(i) = s[from..].find(attr) {
            let v0 = from + i + attr.len();
            let Some(len) = s[v0..].find('"') else { break };
            let repl = if attr.contains("initials") {
                "A"
            } else {
                "Author"
            };
            if &s[v0..v0 + len] != repl {
                s.replace_range(v0..v0 + len, repl);
                n += 1;
            }
            from = v0 + repl.len() + 1;
        }
    }
    // Excel comments keep authors as <author>Name</author>.
    if s.contains("<authors>") {
        let mut from = 0;
        while let Some(i) = s[from..].find("<author>") {
            let v0 = from + i + 8;
            let Some(len) = s[v0..].find("</author>") else {
                break;
            };
            s.replace_range(v0..v0 + len, "Author");
            n += 1;
            from = v0 + 6;
        }
    }
    (s, n)
}

/// BLAKE2b-256 of a whole file, as hex (to find duplicates).
pub fn hash(mut r: impl Read, cancel: &AtomicBool) -> Result<String, Error> {
    use blake2::Digest;
    let mut h = blake2::Blake2b::<blake2::digest::consts::U32>::new();
    let mut buf = vec![0u8; 256 * 1024];
    loop {
        stop(cancel)?;
        let k = r.read(&mut buf)?;
        if k == 0 {
            break;
        }
        h.update(&buf[..k]);
    }
    Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    static NO: AtomicBool = AtomicBool::new(false);

    #[test]
    fn encrypt_round_trip_and_tamper() {
        for size in [0usize, 5, CHUNK as usize, CHUNK as usize + 3] {
            let data: Vec<u8> = (0..size).map(|i| (i * 7 % 251) as u8).collect();
            let mut enc = Vec::new();
            encrypt(
                Cursor::new(&data),
                size as u64,
                &mut enc,
                "correct horse",
                &NO,
                |_| {},
            )
            .unwrap();
            assert_eq!(&enc[..6], MAGIC);
            assert_eq!(
                enc.len(),
                HEADER + size.div_ceil(CHUNK as usize).max(1) * 16 + size
            );
            let mut dec = Vec::new();
            decrypt(
                Cursor::new(&enc),
                enc.len() as u64,
                &mut dec,
                "correct horse",
                &NO,
                |_| {},
            )
            .unwrap();
            assert_eq!(dec, data, "size {size}");
            let wrong = decrypt(
                Cursor::new(&enc),
                enc.len() as u64,
                &mut Vec::new(),
                "wrong",
                &NO,
                |_| {},
            );
            assert!(
                matches!(wrong, Err(Error::User(ref m)) if m.contains("password is wrong")),
                "{wrong:?}"
            );
            if size > CHUNK as usize {
                // Dropping the last chunk is caught: the new last chunk wasn't sealed as last.
                let cut = &enc[..HEADER + CHUNK as usize + 16];
                assert!(
                    decrypt(
                        Cursor::new(cut),
                        cut.len() as u64,
                        &mut Vec::new(),
                        "correct horse",
                        &NO,
                        |_| {}
                    )
                    .is_err()
                );
            }
            let mut flipped = enc.clone();
            let k = flipped.len() - 1;
            flipped[k] ^= 1;
            assert!(
                decrypt(
                    Cursor::new(&flipped),
                    flipped.len() as u64,
                    &mut Vec::new(),
                    "correct horse",
                    &NO,
                    |_| {}
                )
                .is_err()
            );
        }
        assert!(
            decrypt(
                Cursor::new(b"hello world, not encrypted at all, long enough"),
                46,
                &mut Vec::new(),
                "x",
                &NO,
                |_| {}
            )
            .is_err()
        );
    }

    #[test]
    fn split_and_join_in_any_order() {
        let dir = std::env::temp_dir().join(format!("utk-split-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let data: Vec<u8> = (0..5000u32).map(|i| (i % 256) as u8).collect();
        let parts = split("movie.mp4", Cursor::new(&data), 5000, 2048, &dir, &NO).unwrap();
        assert_eq!(
            parts.iter().map(|p| p.0.as_str()).collect::<Vec<_>>(),
            vec!["movie.mp4.001", "movie.mp4.002", "movie.mp4.003"]
        );
        let mut files: Vec<(String, File)> = parts
            .iter()
            .map(|p| (p.0.clone(), File::open(&p.1).unwrap()))
            .collect();
        files.reverse();
        let mut out = Vec::new();
        assert_eq!(join(files, &mut out, &NO).unwrap(), "movie.mp4");
        assert_eq!(out, data);
        let gap: Vec<(String, File)> = [0, 2]
            .iter()
            .map(|&i| (parts[i].0.clone(), File::open(&parts[i].1).unwrap()))
            .collect();
        assert!(
            matches!(join(gap, &mut Vec::new(), &NO), Err(Error::User(ref m)) if m.contains("002 is missing"))
        );
        assert_eq!(part_of("a.b.010"), Some(("a.b".into(), 10)));
        assert_eq!(part_of("a.txt"), None);
        assert_eq!(
            hash(Cursor::new(b"abc"), &NO).unwrap(),
            "bddd813c634239723171ef3fee98579b94964e3bb1cb3e427262c8c068d52319"
        );
    }

    #[test]
    fn office_metadata_is_cleared() {
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let o = zip::write::SimpleFileOptions::default();
        z.start_file("[Content_Types].xml", o).unwrap();
        z.write_all(b"<Types/>").unwrap();
        z.start_file("docProps/core.xml", o).unwrap();
        z.write_all(br#"<cp:coreProperties xmlns:cp="x" xmlns:dc="y"><dc:creator>Ana Lima</dc:creator><cp:lastModifiedBy>Ravi &amp; Co</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">2026-01-02T03:04:05Z</dcterms:created></cp:coreProperties>"#).unwrap();
        z.start_file("docProps/app.xml", o).unwrap();
        z.write_all(b"<Properties><Company>Acme</Company><Pages>3</Pages><Manager/></Properties>")
            .unwrap();
        z.start_file("word/comments.xml", o).unwrap();
        z.write_all(br#"<w:comments><w:comment w:id="0" w:author="Ana Lima" w:initials="AL"><w:p/></w:comment></w:comments>"#).unwrap();
        z.start_file("word/document.xml", o).unwrap();
        z.write_all(br#"<w:document><w:ins w:author="Ravi"><w:t>hi</w:t></w:ins></w:document>"#)
            .unwrap();
        let bytes = z.finish().unwrap().into_inner();
        let p = std::env::temp_dir().join(format!("utk-meta-{}.docx", std::process::id()));
        std::fs::write(&p, &bytes).unwrap();
        let (out, found) = clean_office("a.docx", File::open(&p).unwrap()).unwrap();
        assert_eq!(
            found[..4],
            [
                "Author: Ana Lima".to_string(),
                "Last edited by: Ravi & Co".into(),
                "Created: 2026-01-02T03:04:05Z".into(),
                "Company: Acme".into()
            ]
        );
        let mut back = zip::ZipArchive::new(Cursor::new(out)).unwrap();
        let mut s = String::new();
        back.by_name("docProps/core.xml")
            .unwrap()
            .read_to_string(&mut s)
            .unwrap();
        assert!(!s.contains("Ana"));
        s.clear();
        back.by_name("docProps/app.xml")
            .unwrap()
            .read_to_string(&mut s)
            .unwrap();
        assert_eq!(s, "<Properties><Pages>3</Pages></Properties>");
        s.clear();
        back.by_name("word/comments.xml")
            .unwrap()
            .read_to_string(&mut s)
            .unwrap();
        assert!(s.contains(r#"w:author="Author" w:initials="A""#) && !s.contains("Ana"));
        s.clear();
        back.by_name("word/document.xml")
            .unwrap()
            .read_to_string(&mut s)
            .unwrap();
        assert!(!s.contains("Ravi"));
        let not = std::env::temp_dir().join(format!("utk-meta-{}.txt", std::process::id()));
        std::fs::write(&not, b"plain").unwrap();
        assert!(matches!(
            clean_office("a.txt", File::open(&not).unwrap()),
            Err(Error::User(_))
        ));
    }
}
