//! Photos and files phones make or receive that other apps can't open or fix:
//! - **Motion photos:** the short video Samsung and Pixel cameras hide inside a JPEG.
//! - **Camera RAW:** the full-size picture the camera stores inside the RAW file.
//! - **Photoshop PSD:** the picture and each layer.
//! - **Google Takeout:** photos whose dates and places sit in JSON files beside them.
//! - **Photo fingerprints,** for finding near-identical shots.
//! - **Comic pages** in reading order.
//!
//! Emails and Kindle books are read in `pdfin::opens`, beside the other document readers.

use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use image::{DynamicImage, GrayImage, RgbaImage, imageops};
use serde::Deserialize;

use crate::Error;
use crate::image::Format;
use crate::pdf::{Out, stem, user};

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Op {
    /// "video" (the clip), "still" (the photo without it) or "both".
    Motion {
        #[serde(default = "video")]
        keep: String,
    },
    Raw {
        #[serde(default = "q92")]
        quality: u8,
    },
    /// `save`: "image", "layers" or "both"; `format`: "png" or "jpg".
    Psd {
        #[serde(default = "image_only")]
        save: String,
        #[serde(default = "png")]
        format: String,
    },
    Mobi,
    Mail,
}

fn video() -> String {
    "video".into()
}
fn q92() -> u8 {
    92
}
fn image_only() -> String {
    "image".into()
}
fn png() -> String {
    "png".into()
}

pub fn each(op: &Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    match op {
        Op::Motion { keep } => motion(name, b, keep),
        Op::Raw { quality } => raw(name, b, *quality),
        Op::Psd { save, format } => psd(name, b, save, format),
        Op::Mobi => crate::pdfin::mobi_epub(name, b),
        Op::Mail => crate::pdfin::mail(name, b),
    }
}

// ---------- JPEG structure ----------

/// A JPEG found in a file: where it starts and ends, and its size in pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Jpeg {
    start: usize,
    end: usize,
    w: u32,
    h: u32,
}

/// The JPEG starting at `start`, walked marker by marker to its end; None if it isn't a whole
/// baseline or progressive JPEG (lossless JPEG holds RAW sensor data, not a picture).
fn jpeg_at(b: &[u8], start: usize) -> Option<Jpeg> {
    if b.get(start..start + 3)? != [0xFF, 0xD8, 0xFF] {
        return None;
    }
    let mut i = start + 2;
    let (mut w, mut h) = (0u32, 0u32);
    loop {
        // Fill bytes before a marker are allowed.
        while b.get(i) == Some(&0xFF) && b.get(i + 1) == Some(&0xFF) {
            i += 1;
        }
        if *b.get(i)? != 0xFF {
            return None;
        }
        let m = *b.get(i + 1)?;
        match m {
            0xD9 => {
                return (w > 0 && h > 0).then_some(Jpeg {
                    start,
                    end: i + 2,
                    w,
                    h,
                });
            }
            0x01 | 0xD0..=0xD7 => i += 2,
            _ => {
                let len = u16::from_be_bytes([*b.get(i + 2)?, *b.get(i + 3)?]) as usize;
                if len < 2 {
                    return None;
                }
                match m {
                    0xC0..=0xC2 => {
                        h = u16::from_be_bytes([*b.get(i + 5)?, *b.get(i + 6)?]) as u32;
                        w = u16::from_be_bytes([*b.get(i + 7)?, *b.get(i + 8)?]) as u32;
                    }
                    // Lossless, hierarchical and arithmetic-coded frames: not a picture to keep.
                    0xC3 | 0xC5..=0xC7 | 0xC9..=0xCB | 0xCD..=0xCF => return None,
                    _ => {}
                }
                i += 2 + len;
                if m == 0xDA {
                    // Scan data runs to the next marker that isn't a stuffed byte or a restart.
                    loop {
                        let k = i + memchr(&b[i.min(b.len())..], 0xFF)?;
                        let next = *b.get(k + 1)?;
                        if next == 0 || (0xD0..=0xD7).contains(&next) {
                            i = k + 2;
                        } else {
                            i = k;
                            break;
                        }
                    }
                }
            }
        }
    }
}

fn memchr(b: &[u8], x: u8) -> Option<usize> {
    b.iter().position(|&c| c == x)
}

/// Every whole JPEG inside the bytes: previews in RAW files, the photo in front of a motion photo.
fn jpegs(b: &[u8]) -> Vec<Jpeg> {
    let mut out = Vec::new();
    let mut i = 0;
    while i + 3 <= b.len() {
        match b[i..].windows(3).position(|w| w == [0xFF, 0xD8, 0xFF]) {
            Some(k) => {
                let at = i + k;
                match jpeg_at(b, at) {
                    Some(j) => {
                        out.push(j);
                        // Thumbnails sit inside a bigger JPEG's header: look inside it too.
                        i = at + 3;
                    }
                    None => i = at + 3,
                }
            }
            None => break,
        }
    }
    out
}

// ---------- motion photos ----------

/// Where the video in a motion photo starts: an MP4 "ftyp" box after the photo.
fn motion_video_at(b: &[u8], from: usize) -> Option<usize> {
    let mut i = from;
    while let Some(k) = b.get(i..)?.windows(4).position(|w| w == b"ftyp") {
        let at = i + k;
        if at >= 4 {
            let size = u32::from_be_bytes([b[at - 4], b[at - 3], b[at - 2], b[at - 1]]);
            if (8..=512).contains(&size) {
                return Some(at - 4);
            }
        }
        i = at + 4;
    }
    None
}

fn motion(name: &str, b: &[u8], keep: &str) -> Result<Out, Error> {
    let Some(photo) = jpeg_at(b, 0) else {
        return user(
            "This isn't a JPEG photo. Motion photos are JPEG files from Samsung and Pixel cameras.",
        );
    };
    let Some(at) = motion_video_at(b, photo.end) else {
        return user(
            "This photo has no video inside it. Turn on Motion photo (Samsung) or Top Shot (Pixel) and take a new one.",
        );
    };
    let base = stem(name);
    let mut files = Vec::new();
    if keep != "still" {
        files.push((format!("{base}.mp4"), b[at..].to_vec(), "video/mp4"));
    }
    if keep != "video" {
        files.push((
            format!("{base} (photo).jpg"),
            b[..photo.end].to_vec(),
            "image/jpeg",
        ));
    }
    let secs = mp4_seconds(&b[at..]);
    Ok(Out {
        files,
        text: Some(match secs {
            Some(s) => format!("A {s:.1}-second video was inside the photo."),
            None => "A video was inside the photo.".into(),
        }),
    })
}

/// An MP4's length in seconds, from its movie header.
fn mp4_seconds(b: &[u8]) -> Option<f64> {
    let moov = find_box(b, b"moov")?;
    let mvhd = find_box(&b[moov.0..moov.1], b"mvhd")?;
    let h = &b[moov.0 + mvhd.0..moov.0 + mvhd.1];
    let v = *h.first()?;
    let (scale, dur) = if v == 1 {
        (
            u32::from_be_bytes(h.get(20..24)?.try_into().ok()?) as f64,
            u64::from_be_bytes(h.get(24..32)?.try_into().ok()?) as f64,
        )
    } else {
        (
            u32::from_be_bytes(h.get(12..16)?.try_into().ok()?) as f64,
            u32::from_be_bytes(h.get(16..20)?.try_into().ok()?) as f64,
        )
    };
    (scale > 0.0).then(|| dur / scale)
}

/// The body (start, end) of the first box of this type among the boxes in `b`.
fn find_box(b: &[u8], kind: &[u8; 4]) -> Option<(usize, usize)> {
    let mut i = 0;
    while i + 8 <= b.len() {
        let size = u32::from_be_bytes(b[i..i + 4].try_into().ok()?) as u64;
        let (head, size) = match size {
            1 => (
                16,
                u64::from_be_bytes(b.get(i + 8..i + 16)?.try_into().ok()?),
            ),
            0 => (8, (b.len() - i) as u64),
            s => (8, s),
        };
        if size < head as u64 {
            return None;
        }
        let end = (i as u64 + size).min(b.len() as u64) as usize;
        if &b[i + 4..i + 8] == kind {
            return Some((i + head, end));
        }
        i = end;
    }
    None
}

// ---------- camera RAW ----------

/// The orientation (EXIF 1–8) in the first TIFF header of the file, if any.
fn raw_orientation(b: &[u8]) -> u16 {
    let span = &b[..b.len().min(1 << 20)];
    let Some(t) = span.windows(4).position(|w| w == b"II*\0" || w == b"MM\0*") else {
        return 1;
    };
    let t = &b[t..];
    let le = t[0] == b'I';
    let u16_at = |o: usize| {
        t.get(o..o + 2).map(|x| {
            if le {
                u16::from_le_bytes([x[0], x[1]])
            } else {
                u16::from_be_bytes([x[0], x[1]])
            }
        })
    };
    let u32_at = |o: usize| {
        t.get(o..o + 4).map(|x| {
            let a = [x[0], x[1], x[2], x[3]];
            if le {
                u32::from_le_bytes(a)
            } else {
                u32::from_be_bytes(a)
            }
        })
    };
    let Some(ifd) = u32_at(4).map(|x| x as usize) else {
        return 1;
    };
    let n = u16_at(ifd).unwrap_or(0) as usize;
    (0..n.min(256))
        .map(|k| ifd + 2 + k * 12)
        .find(|&e| u16_at(e) == Some(0x0112))
        .and_then(|e| u16_at(e + 8))
        .filter(|o| (1..=8).contains(o))
        .unwrap_or(1)
}

fn orient(img: DynamicImage, o: u16) -> DynamicImage {
    match o {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

/// RAW files below this many pixels on the long side only carry a thumbnail.
const RAW_MIN_SIDE: u32 = 1600;

fn raw(name: &str, b: &[u8], quality: u8) -> Result<Out, Error> {
    let tiff = b.starts_with(b"II") || b.starts_with(b"MM");
    let bmff = b.get(4..8) == Some(b"ftyp");
    let fuji = b.starts_with(b"FUJIFILMCCD-RAW");
    if !(tiff || bmff || fuji) {
        return user(
            "This isn't a camera RAW file. Pick DNG, CR2, CR3, NEF, ARW, RAF, ORF, RW2 or PEF.",
        );
    }
    let Some(best) = jpegs(b)
        .into_iter()
        .max_by_key(|j| u64::from(j.w) * u64::from(j.h))
    else {
        return user("This RAW file holds no picture to convert, only the sensor data.");
    };
    if best.w.max(best.h) < RAW_MIN_SIDE {
        return user(format!(
            "This RAW file only holds a small preview ({} × {}), so it can't be converted at full size. Phone DNG files often work like this.",
            best.w, best.h
        ));
    }
    let img = crate::image::decode(&b[best.start..best.end])?;
    let img = orient(img, raw_orientation(b)).to_rgba8();
    let out = crate::image::encode_rgba(&img, Format::Jpg, quality.clamp(40, 100), "#ffffff")?;
    Ok(Out {
        files: vec![(format!("{}.jpg", stem(name)), out, "image/jpeg")],
        text: Some(format!(
            "{} × {} pixels: the full-size picture the camera made from this RAW.",
            img.width(),
            img.height()
        )),
    })
}

// ---------- Photoshop ----------

fn psd(name: &str, b: &[u8], save: &str, format: &str) -> Result<Out, Error> {
    if !b.starts_with(b"8BPS") {
        return user("This isn't a Photoshop file. Pick a .psd.");
    }
    if b.get(4..6) == Some(&[0, 2]) {
        return user("Large-document .psb files aren't supported; save it as .psd.");
    }
    let p = psd::Psd::from_bytes(b)
        .map_err(|e| Error::User(format!("This PSD can't be read ({e}).")))?;
    let (w, h) = (p.width(), p.height());
    if u64::from(w) * u64::from(h) > 100_000_000 {
        return user("This PSD is too large to open here (over 100 megapixels).");
    }
    if !matches!(p.depth(), psd::PsdDepth::Eight) {
        return user("Only 8-bit PSD files are supported. Save it as 8 bits per channel.");
    }
    let fmt = if format == "jpg" {
        Format::Jpg
    } else {
        Format::Png
    };
    let picture = |rgba: Vec<u8>| -> Result<Vec<u8>, Error> {
        let img = RgbaImage::from_raw(w, h, rgba)
            .ok_or_else(|| Error::User("This PSD's picture is damaged.".into()))?;
        crate::image::encode_rgba(&img, fmt, 90, "#ffffff")
    };
    let base = stem(name);
    let mut files = Vec::new();
    if save != "layers" {
        // The saved composite, unless Photoshop left it out ("Maximize compatibility" off): then the layers.
        let mut rgba = p.rgba();
        if rgba.as_chunks::<4>().0.iter().all(|px| px[3] == 0) && !p.layers().is_empty() {
            rgba = p
                .flatten_layers_rgba(&|(_, l)| l.visible())
                .map_err(|e| Error::User(format!("This PSD's layers can't be combined ({e}).")))?;
        }
        files.push((format!("{base}.{}", fmt.ext()), picture(rgba)?, fmt.mime()));
    }
    let n = p.layers().len();
    if save != "image" {
        if n == 0 {
            return user("This PSD has no separate layers.");
        }
        for (k, l) in p.layers().iter().enumerate() {
            let clean: String = l
                .name()
                .chars()
                .map(|c| if "/\\:*?\"<>|".contains(c) { '-' } else { c })
                .collect();
            // Layers keep the canvas size, so they line up when stacked again.
            files.push((
                format!("{base} layer {:02} {}.png", k + 1, clean.trim()),
                {
                    let img = RgbaImage::from_raw(w, h, l.rgba())
                        .ok_or_else(|| Error::User("A layer of this PSD is damaged.".into()))?;
                    crate::image::encode_rgba(&img, Format::Png, 90, "#ffffff")?
                },
                "image/png",
            ));
        }
    }
    Ok(Out {
        files,
        text: Some(format!(
            "{w} × {h} pixels, {n} {}.",
            if n == 1 { "layer" } else { "layers" }
        )),
    })
}

// ---------- photo fingerprints ----------

/// A photo's fingerprint for finding lookalikes: a 64-bit difference hash (hex), how sharp it is
/// (variance of the Laplacian on a 512-pixel copy), and its size.
#[derive(Debug, Clone, serde::Serialize)]
pub struct Print {
    pub hash: String,
    pub sharp: f32,
    pub w: u32,
    pub h: u32,
}

pub fn print(b: &[u8]) -> Result<Print, Error> {
    let img = crate::image::decode(b)?;
    let (w, h) = (img.width(), img.height());
    let small: GrayImage = img.thumbnail(512, 512).to_luma8();
    let tiny = imageops::resize(&small, 9, 8, imageops::FilterType::Triangle);
    let mut hash = 0u64;
    for y in 0..8 {
        for x in 0..8 {
            hash <<= 1;
            if tiny.get_pixel(x, y)[0] > tiny.get_pixel(x + 1, y)[0] {
                hash |= 1;
            }
        }
    }
    Ok(Print {
        hash: format!("{hash:016x}"),
        sharp: sharpness(&small),
        w,
        h,
    })
}

fn sharpness(g: &GrayImage) -> f32 {
    let (w, h) = g.dimensions();
    if w < 3 || h < 3 {
        return 0.0;
    }
    let px = |x: u32, y: u32| f32::from(g.get_pixel(x, y)[0]);
    let (mut sum, mut sq, mut n) = (0.0f64, 0.0f64, 0.0f64);
    for y in 1..h - 1 {
        for x in 1..w - 1 {
            let l = 4.0 * px(x, y) - px(x - 1, y) - px(x + 1, y) - px(x, y - 1) - px(x, y + 1);
            sum += f64::from(l);
            sq += f64::from(l * l);
            n += 1.0;
        }
    }
    let mean = sum / n;
    (sq / n - mean * mean) as f32
}

// ---------- comics ----------

/// Comparing names as people read them: "page 2" before "page 10".
pub fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let (mut a, mut b) = (a.as_bytes(), b.as_bytes());
    loop {
        match (a.first(), b.first()) {
            (None, None) => return std::cmp::Ordering::Equal,
            (None, _) => return std::cmp::Ordering::Less,
            (_, None) => return std::cmp::Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let da = a.iter().take_while(|c| c.is_ascii_digit()).count();
                let db = b.iter().take_while(|c| c.is_ascii_digit()).count();
                let (na, nb) = (&a[..da], &b[..db]);
                let trim = |s: &[u8]| -> usize { s.iter().take_while(|&&c| c == b'0').count() };
                let (ta, tb) = (&na[trim(na)..], &nb[trim(nb)..]);
                let o = ta.len().cmp(&tb.len()).then_with(|| ta.cmp(tb));
                if o != std::cmp::Ordering::Equal {
                    return o;
                }
                a = &a[da..];
                b = &b[db..];
            }
            (Some(x), Some(y)) => {
                let o = x.to_ascii_lowercase().cmp(&y.to_ascii_lowercase());
                if o != std::cmp::Ordering::Equal {
                    return o;
                }
                a = &a[1..];
                b = &b[1..];
            }
        }
    }
}

/// The pages of an extracted comic, in reading order: pictures only, skipping hidden files.
pub fn comic_pages(written: &[(String, PathBuf, u64)]) -> Vec<(String, PathBuf)> {
    let mut v: Vec<(String, PathBuf)> = written
        .iter()
        .filter(|(rel, _, _)| {
            let base = rel.rsplit('/').next().unwrap_or(rel);
            let ext = base.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
            !base.starts_with('.')
                && !rel.contains("__MACOSX")
                && matches!(
                    ext.as_str(),
                    "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp"
                )
        })
        .map(|(rel, p, _)| (rel.clone(), p.clone()))
        .collect();
    v.sort_by(|a, b| natural_cmp(&a.0, &b.0));
    v
}

// ---------- Google Takeout ----------

/// What a Takeout JSON file says about its photo: when it was taken (seconds, UTC) and where.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Sidecar {
    pub taken: i64,
    pub place: Option<(f64, f64, f64)>,
}

/// The photo's original name ("title") and what the JSON says, or None if it isn't a Takeout photo JSON.
pub fn read_sidecar(json: &[u8]) -> Option<(String, Sidecar)> {
    let v: serde_json::Value = serde_json::from_slice(json).ok()?;
    let title = v.get("title")?.as_str()?.to_string();
    let ts = |k: &str| {
        let t = v.get(k)?.get("timestamp")?;
        t.as_str()
            .and_then(|s| s.parse::<i64>().ok())
            .or_else(|| t.as_i64())
    };
    let taken = ts("photoTakenTime").or_else(|| ts("creationTime"))?;
    let geo = |k: &str| {
        let g = v.get(k)?;
        let f = |n: &str| g.get(n).and_then(serde_json::Value::as_f64).unwrap_or(0.0);
        let (lat, lon, alt) = (f("latitude"), f("longitude"), f("altitude"));
        (lat != 0.0 || lon != 0.0).then_some((lat, lon, alt))
    };
    Some((
        title,
        Sidecar {
            taken,
            place: geo("geoData").or_else(|| geo("geoDataExif")),
        },
    ))
}

/// The photo a JSON file's own name points to: "IMG_1.jpg.supplemental-metadata(1).json" → "IMG_1(1).jpg".
fn json_target(json_name: &str) -> Option<String> {
    let s = json_name.strip_suffix(".json")?;
    // "(1)" at the end belongs before the photo's extension.
    let (s, dup) = match s.rfind('(') {
        Some(i)
            if s.ends_with(')') && s[i + 1..s.len() - 1].chars().all(|c| c.is_ascii_digit()) =>
        {
            (&s[..i], &s[i..])
        }
        _ => (s, ""),
    };
    // ".supplemental-metadata", cut short when the name hit Google's length limit.
    let s = match s.rfind(".s") {
        Some(i) if "supplemental-metadata".starts_with(&s[i + 1..]) && s.len() - i > 2 => &s[..i],
        _ => s,
    };
    Some(match s.rfind('.') {
        Some(i) if !dup.is_empty() => format!("{}{dup}{}", &s[..i], &s[i..]),
        _ => format!("{s}{dup}"),
    })
}

/// Endings Google Photos adds to edited copies, in its languages people most use.
const EDITED: [&str; 6] = [
    "-edited",
    "-bearbeitet",
    "-modifié",
    "-editado",
    "-modificato",
    "-bewerkt",
];

/// The sidecar for a photo in `dir` named `name`.
fn sidecar_for<'a>(
    by_json: &'a HashMap<(String, String), Sidecar>,
    by_title: &'a HashMap<(String, String), Sidecar>,
    dir: &str,
    name: &str,
) -> Option<&'a Sidecar> {
    let key = |n: &str| (dir.to_string(), n.to_lowercase());
    if let Some(s) = by_json.get(&key(name)).or_else(|| by_title.get(&key(name))) {
        return Some(s);
    }
    // An edited copy shares its original's JSON.
    let (base, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    for e in EDITED {
        if let Some(orig) = base.strip_suffix(e) {
            let n = if ext.is_empty() {
                orig.to_string()
            } else {
                format!("{orig}.{ext}")
            };
            if let Some(s) = by_json.get(&key(&n)).or_else(|| by_title.get(&key(&n))) {
                return Some(s);
            }
        }
    }
    // Long names are cut short in the JSON's name: the longest JSON name this photo's name starts with.
    let lower = name.to_lowercase();
    by_json
        .iter()
        .filter(|((d, n), _)| d == dir && n.len() >= 30 && lower.starts_with(n.as_str()))
        .max_by_key(|((_, n), _)| n.len())
        .map(|(_, s)| s)
}

/// A JPEG's EXIF block in the file: where the TIFF data starts, or None if there's no EXIF.
fn has_exif(b: &[u8]) -> bool {
    let mut i = 2;
    while i + 10 <= b.len() && b[i] == 0xFF {
        let m = b[i + 1];
        if m == 0xDA || m == 0xD9 {
            return false;
        }
        if m == 0xE1 && &b[i + 4..i + 10] == b"Exif\0\0" {
            return true;
        }
        i += 2 + (((b[i + 2] as usize) << 8) | b[i + 3] as usize);
    }
    false
}

/// A small EXIF block (big-endian TIFF): the date taken with its offset, and the GPS place.
fn exif_block(local: &str, offset: &str, place: Option<(f64, f64, f64)>) -> Vec<u8> {
    // Each IFD: count, 12-byte entries, next-IFD 0; values that don't fit in 4 bytes go after.
    struct Ifd {
        entries: Vec<(u16, u16, u32, Vec<u8>)>,
    }
    let ascii = |s: &str| {
        let mut v = s.as_bytes().to_vec();
        v.push(0);
        v
    };
    let rational = |parts: &[(u32, u32)]| {
        parts
            .iter()
            .flat_map(|(n, d)| n.to_be_bytes().into_iter().chain(d.to_be_bytes()))
            .collect::<Vec<u8>>()
    };
    let dms = |x: f64| {
        let x = x.abs();
        let d = x.floor();
        let m = ((x - d) * 60.0).floor();
        let s = ((x - d) * 60.0 - m) * 60.0;
        rational(&[
            (d as u32, 1),
            (m as u32, 1),
            ((s * 1000.0).round() as u32, 1000),
        ])
    };
    let mut ifd0 = Ifd {
        entries: vec![(0x0132, 2, 20, ascii(local))],
    };
    let exif = Ifd {
        entries: vec![
            (0x9003, 2, 20, ascii(local)),
            (0x9004, 2, 20, ascii(local)),
            (0x9011, 2, 7, ascii(offset)),
        ],
    };
    let gps = place.map(|(lat, lon, alt)| Ifd {
        entries: vec![
            (0x0000, 1, 4, vec![2, 3, 0, 0]),
            (0x0001, 2, 2, ascii(if lat < 0.0 { "S" } else { "N" })),
            (0x0002, 5, 3, dms(lat)),
            (0x0003, 2, 2, ascii(if lon < 0.0 { "W" } else { "E" })),
            (0x0004, 5, 3, dms(lon)),
            (0x0005, 1, 1, vec![u8::from(alt < 0.0)]),
            (
                0x0006,
                5,
                1,
                rational(&[((alt.abs() * 100.0).round() as u32, 100)]),
            ),
        ],
    });
    // Pointers from IFD0 to the others, filled in once their places are known.
    ifd0.entries.push((0x8769, 4, 1, vec![0; 4]));
    if gps.is_some() {
        ifd0.entries.push((0x8825, 4, 1, vec![0; 4]));
    }
    let size = |d: &Ifd| {
        2 + d.entries.len() * 12
            + 4
            + d.entries
                .iter()
                .map(|e| {
                    if e.3.len() > 4 {
                        e.3.len() + (e.3.len() & 1)
                    } else {
                        0
                    }
                })
                .sum::<usize>()
    };
    let at0 = 8;
    let at_exif = at0 + size(&ifd0);
    let at_gps = at_exif + size(&exif);
    ifd0.entries[1].3 = (at_exif as u32).to_be_bytes().to_vec();
    if gps.is_some() {
        ifd0.entries[2].3 = (at_gps as u32).to_be_bytes().to_vec();
    }
    let mut t = b"MM\0*\0\0\0\x08".to_vec();
    for (d, start) in [
        (Some(&ifd0), at0),
        (Some(&exif), at_exif),
        (gps.as_ref(), at_gps),
    ] {
        let Some(d) = d else { continue };
        let mut data_at = start + 2 + d.entries.len() * 12 + 4;
        let mut tail = Vec::new();
        t.extend_from_slice(&(d.entries.len() as u16).to_be_bytes());
        for (tag, kind, count, v) in &d.entries {
            t.extend_from_slice(&tag.to_be_bytes());
            t.extend_from_slice(&kind.to_be_bytes());
            t.extend_from_slice(&count.to_be_bytes());
            if v.len() <= 4 {
                let mut x = v.clone();
                x.resize(4, 0);
                t.extend_from_slice(&x);
            } else {
                t.extend_from_slice(&(data_at as u32).to_be_bytes());
                tail.extend_from_slice(v);
                if v.len() & 1 == 1 {
                    tail.push(0);
                }
                data_at += v.len() + (v.len() & 1);
            }
        }
        t.extend_from_slice(&[0; 4]);
        t.extend_from_slice(&tail);
    }
    t
}

/// "+05:30" for minutes east of UTC.
fn offset_text(minutes: i32) -> String {
    let s = if minutes < 0 { '-' } else { '+' };
    let m = minutes.unsigned_abs();
    format!("{s}{:02}:{:02}", m / 60, m % 60)
}

/// The photo with its date (and place) written in, when it has no camera data of its own; and what changed.
/// JPEG gets an EXIF block; PNG an eXIf chunk. Photos that already have EXIF are left as they are.
pub fn fix_photo(b: &[u8], side: &Sidecar, tz_minutes: i32) -> Option<Vec<u8>> {
    let local = crate::exifdate::format(side.taken + i64::from(tz_minutes) * 60);
    let off = offset_text(tz_minutes);
    if b.starts_with(&[0xFF, 0xD8]) {
        if has_exif(b) {
            return None;
        }
        let t = exif_block(&local, &off, side.place);
        let len = (t.len() + 8) as u16;
        let mut out = Vec::with_capacity(b.len() + t.len() + 10);
        out.extend_from_slice(&b[..2]);
        out.extend_from_slice(&[0xFF, 0xE1]);
        out.extend_from_slice(&len.to_be_bytes());
        out.extend_from_slice(b"Exif\0\0");
        out.extend_from_slice(&t);
        out.extend_from_slice(&b[2..]);
        return Some(out);
    }
    if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        if b.windows(4).any(|w| w == b"eXIf") {
            return None;
        }
        // Right after the IHDR chunk (8 signature + 25 IHDR bytes).
        let at = 33;
        if b.len() < at {
            return None;
        }
        let t = exif_block(&local, &off, side.place);
        let mut crc = flate2::Crc::new();
        crc.update(b"eXIf");
        crc.update(&t);
        let mut out = Vec::with_capacity(b.len() + t.len() + 12);
        out.extend_from_slice(&b[..at]);
        out.extend_from_slice(&(t.len() as u32).to_be_bytes());
        out.extend_from_slice(b"eXIf");
        out.extend_from_slice(&t);
        out.extend_from_slice(&crc.sum().to_be_bytes());
        out.extend_from_slice(&b[at..]);
        return Some(out);
    }
    None
}

/// Seconds from 1904 (QuickTime's epoch) to 1970.
const MAC_EPOCH: i64 = 2_082_844_800;

/// Writes the date taken into an MP4 or MOV file's movie header, in place. True if it was written.
pub fn fix_video(path: &Path, side: &Sidecar) -> Result<bool, Error> {
    let mut f = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)?;
    let len = f.metadata()?.len();
    // Find "moov" among the top-level boxes, then "mvhd" inside it.
    let mut at = 0u64;
    let mut head = [0u8; 16];
    while at + 8 <= len {
        f.seek(SeekFrom::Start(at))?;
        f.read_exact(&mut head[..8])?;
        let mut size = u64::from(u32::from_be_bytes(head[..4].try_into().unwrap()));
        let mut hl = 8;
        if size == 1 {
            f.read_exact(&mut head[8..16])?;
            size = u64::from_be_bytes(head[8..16].try_into().unwrap());
            hl = 16;
        } else if size == 0 {
            size = len - at;
        }
        if size < hl {
            return Ok(false);
        }
        if &head[4..8] == b"moov" {
            let body = (size - hl).min(64 << 20) as usize;
            let mut moov = vec![0u8; body];
            f.read_exact(&mut moov)?;
            let Some((s, _)) = find_box(&moov, b"mvhd") else {
                return Ok(false);
            };
            let t = (side.taken + MAC_EPOCH).max(0) as u64;
            let v = moov.get(s).copied().unwrap_or(0);
            let pos = at + hl + s as u64 + 4;
            f.seek(SeekFrom::Start(pos))?;
            if v == 1 {
                f.write_all(&t.to_be_bytes())?;
                f.write_all(&t.to_be_bytes())?;
            } else {
                let t = t.min(u64::from(u32::MAX)) as u32;
                f.write_all(&t.to_be_bytes())?;
                f.write_all(&t.to_be_bytes())?;
            }
            return Ok(true);
        }
        at += size;
    }
    Ok(false)
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeoutOpts {
    /// Minutes east of UTC for the dates written into photos (the phone's time zone).
    #[serde(default)]
    pub tz_minutes: i32,
    /// Start each name with the date taken ("2021-07-04 15.02.11 IMG_1.jpg"), so any app sorts them right.
    #[serde(default)]
    pub date_names: bool,
}

/// One file the fixer wrote: its name (with its album folder), path and size.
pub type Written = (String, PathBuf, u64);

const MEDIA: [&str; 17] = [
    "jpg", "jpeg", "png", "heic", "heif", "gif", "webp", "bmp", "tif", "tiff", "dng", "mp4", "mov",
    "m4v", "3gp", "avi", "mkv",
];

fn ext_of(name: &str) -> String {
    name.rsplit_once('.')
        .map(|x| x.1.to_ascii_lowercase())
        .unwrap_or_default()
}

/// Fixes the photos and videos in Google Takeout files: ZIP downloads, or the photos and JSON files themselves.
/// Writes each into `out_dir` under its album folder, and returns them with a report.
/// `progress(done, total)` is called per input.
pub fn takeout(
    inputs: Vec<(String, File)>,
    out_dir: &Path,
    o: &TakeoutOpts,
    cancel: &AtomicBool,
    mut progress: impl FnMut(usize, usize),
) -> Result<(Vec<Written>, String), Error> {
    let total = inputs.len();
    let mut by_json = HashMap::new();
    let mut by_title = HashMap::new();
    let mut zips = Vec::new();
    let mut loose = Vec::new();
    // First every JSON, from the ZIPs and loose files alike: a photo's JSON can sit in another part.
    for (name, f) in inputs {
        let mut f = f;
        let mut head = [0u8; 4];
        let n = f.read(&mut head)?;
        f.seek(SeekFrom::Start(0))?;
        if n == 4 && head == *b"PK\x03\x04" {
            let mut z = zip::ZipArchive::new(BufReader::new(f))
                .map_err(|e| Error::User(format!("{name} isn't a whole ZIP ({e}).")))?;
            for i in 0..z.len() {
                let mut e = z.by_index(i).map_err(|e| Error::User(e.to_string()))?;
                let path = e
                    .name()
                    .map_err(|e| Error::User(e.to_string()))?
                    .replace('\\', "/");
                if !path.to_ascii_lowercase().ends_with(".json") || e.size() > 1 << 20 {
                    continue;
                }
                let mut v = Vec::with_capacity(e.size() as usize);
                e.read_to_end(&mut v)?;
                remember(&path, &v, &mut by_json, &mut by_title);
            }
            zips.push((name, z));
        } else if name.to_ascii_lowercase().ends_with(".json") {
            let mut v = Vec::new();
            f.take(1 << 20).read_to_end(&mut v)?;
            remember(&name, &v, &mut by_json, &mut by_title);
        } else {
            loose.push((name, f));
        }
    }
    let mut out: Vec<Written> = Vec::new();
    let mut seen: HashMap<String, std::collections::HashSet<String>> = HashMap::new();
    let (mut dated, mut placed, mut kept, mut missing) = (0usize, 0usize, 0usize, 0usize);
    let mut done = 0;
    let mut write =
        |path: &str, read: &mut dyn Read, size: u64, out: &mut Vec<Written>| -> Result<(), Error> {
            if cancel.load(Ordering::Relaxed) {
                return Err(Error::Cancelled);
            }
            let (dir, name) = path.rsplit_once('/').unwrap_or(("", path));
            let album = dir.rsplit('/').next().unwrap_or("");
            let side = sidecar_for(&by_json, &by_title, dir, name).copied();
            let ext = ext_of(name);
            let mut target = name.to_string();
            if let (Some(s), true) = (side, o.date_names) {
                let d = crate::exifdate::format(s.taken + i64::from(o.tz_minutes) * 60);
                // "2021:07:04 15:02:11" → "2021-07-04 15.02.11"
                let d = d.replacen(':', "-", 2).replace(':', ".");
                target = format!("{d} {name}");
            }
            // Names are made unique within each album folder.
            let target =
                crate::archive::unique_name(&target, seen.entry(album.to_string()).or_default());
            let rel = if album.is_empty() {
                target
            } else {
                format!("{album}/{target}")
            };
            let dest = out_dir.join(rel.replace('/', "_"));
            match side {
                None => missing += 1,
                Some(s) => {
                    if s.place.is_some() {
                        placed += 1;
                    }
                }
            }
            if matches!(ext.as_str(), "jpg" | "jpeg" | "png") && size < 200 << 20 {
                let mut v = Vec::with_capacity(size as usize);
                read.read_to_end(&mut v)?;
                let fixed = side.and_then(|s| fix_photo(&v, &s, o.tz_minutes));
                match (&fixed, side) {
                    (Some(_), _) => dated += 1,
                    (None, Some(_)) => kept += 1,
                    _ => {}
                }
                std::fs::write(&dest, fixed.as_deref().unwrap_or(&v))?;
            } else {
                let mut w = BufWriter::new(File::create(&dest)?);
                std::io::copy(read, &mut w)?;
                w.flush()?;
                drop(w);
                if let (Some(s), true) =
                    (side, matches!(ext.as_str(), "mp4" | "mov" | "m4v" | "3gp"))
                    && fix_video(&dest, &s)?
                {
                    dated += 1;
                }
            }
            let size = std::fs::metadata(&dest)?.len();
            out.push((rel, dest, size));
            Ok(())
        };
    for (_, mut z) in zips {
        for i in 0..z.len() {
            let mut e = z.by_index(i).map_err(|e| Error::User(e.to_string()))?;
            let path = e
                .name()
                .map_err(|e| Error::User(e.to_string()))?
                .replace('\\', "/");
            if e.is_dir() || !MEDIA.contains(&ext_of(&path).as_str()) {
                continue;
            }
            let size = e.size();
            write(&path, &mut e, size, &mut out)?;
        }
        done += 1;
        progress(done, total);
    }
    for (name, f) in loose {
        let size = f.metadata()?.len();
        if MEDIA.contains(&ext_of(&name).as_str()) {
            write(&name, &mut BufReader::new(f), size, &mut out)?;
        }
        done += 1;
        progress(done, total);
    }
    if out.is_empty() {
        return user(
            "There are no photos or videos in these files. Pick the Takeout ZIP files, or the photos with their .json files.",
        );
    }
    let mut report = format!("{} photos and videos.", out.len());
    if dated > 0 {
        report.push_str(&format!(" {dated} now carry the date they were taken"));
        if placed > 0 {
            report.push_str(&format!(" ({placed} with the place)"));
        }
        report.push('.');
    }
    if kept > 0 {
        report.push_str(&format!(
            " {kept} already had their camera date, so they're unchanged."
        ));
    }
    if missing > 0 {
        report.push_str(&format!(
            " {missing} had no matching .json file; pick all the Takeout parts together so each photo finds its own."
        ));
    }
    report.push_str(" HEIC, GIF and WebP photos are copied as they are; turn on dated names so they still sort by date.");
    Ok((out, report))
}

/// Notes a JSON file's sidecar under the photo its name points to and under the photo's original title.
fn remember(
    path: &str,
    json: &[u8],
    by_json: &mut HashMap<(String, String), Sidecar>,
    by_title: &mut HashMap<(String, String), Sidecar>,
) {
    let Some((title, side)) = read_sidecar(json) else {
        return;
    };
    let (dir, name) = path.rsplit_once('/').unwrap_or(("", path));
    if let Some(t) = json_target(name) {
        by_json.insert((dir.to_string(), t.to_lowercase()), side);
    }
    by_title
        .entry((dir.to_string(), title.to_lowercase()))
        .or_insert(side);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn jpeg(w: u32, h: u32) -> Vec<u8> {
        let img = RgbaImage::from_fn(w, h, |x, y| {
            image::Rgba([(x * 7) as u8, (y * 5) as u8, 90, 255])
        });
        crate::image::encode_rgba(&img, Format::Jpg, 80, "#fff").unwrap()
    }

    fn mp4() -> Vec<u8> {
        // ftyp, then moov holding an mvhd (version 0): 3 seconds at 1000 a second.
        let mut ftyp = 20u32.to_be_bytes().to_vec();
        ftyp.extend_from_slice(b"ftypisom\0\0\0\0isom");
        let mut mvhd = vec![0u8; 100];
        mvhd[12..16].copy_from_slice(&1000u32.to_be_bytes());
        mvhd[16..20].copy_from_slice(&3000u32.to_be_bytes());
        let mut mv = ((mvhd.len() + 8) as u32).to_be_bytes().to_vec();
        mv.extend_from_slice(b"mvhd");
        mv.extend_from_slice(&mvhd);
        let mut moov = ((mv.len() + 8) as u32).to_be_bytes().to_vec();
        moov.extend_from_slice(b"moov");
        moov.extend_from_slice(&mv);
        [ftyp, moov].concat()
    }

    #[test]
    fn motion_photos_give_up_their_video_and_raw_files_their_picture() {
        let photo = jpeg(64, 48);
        let mut motion_photo = photo.clone();
        motion_photo.extend_from_slice(b"MotionPhoto_Data");
        motion_photo.extend_from_slice(&mp4());
        let o = motion("PXL_1.MP.jpg", &motion_photo, "both").unwrap();
        assert_eq!(o.files[0].0, "PXL_1.MP.mp4");
        assert_eq!(o.files[0].1, mp4());
        assert_eq!(o.files[1].1, photo, "the still is the photo alone");
        assert_eq!(
            o.text.as_deref(),
            Some("A 3.0-second video was inside the photo.")
        );
        assert!(
            motion("a.jpg", &photo, "video").is_err(),
            "a plain photo has no video"
        );

        // A RAW: TIFF header turned 90° (orientation 6), a thumbnail, sensor data, and the full-size preview.
        let mut raw_file =
            b"II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0".to_vec();
        raw_file.extend_from_slice(&jpeg(160, 120));
        raw_file.extend_from_slice(&[0x5Au8; 3000]);
        raw_file.extend_from_slice(&jpeg(2000, 1500));
        let o = raw("DSC_1.NEF", &raw_file, 90).unwrap();
        let img = crate::image::decode(&o.files[0].1).unwrap();
        assert_eq!(
            (img.width(), img.height()),
            (1500, 2000),
            "the biggest picture, turned upright"
        );
        let mut small = raw_file[..26].to_vec();
        small.extend_from_slice(&jpeg(160, 120));
        assert!(
            raw("x.dng", &small, 90)
                .unwrap_err()
                .to_string()
                .contains("small preview")
        );
        // Damaged or cut-short files are refused, never a crash.
        for cut in [10, 400, raw_file.len() / 2] {
            let _ = raw("x.nef", &raw_file[..cut], 90);
            let _ = motion(
                "x.jpg",
                &motion_photo[..cut.min(motion_photo.len())],
                "video",
            );
        }
        assert!(psd("x.psd", b"8BPS\0\x01garbage", "image", "png").is_err());
    }

    #[test]
    fn lookalike_photos_share_a_fingerprint_and_blur_scores_lower() {
        let sharp = RgbaImage::from_fn(300, 200, |x, y| {
            let v = if (x / 60 + y / 50) % 2 == 0 { 200 } else { 50 };
            image::Rgba([v, v, v, 255])
        });
        let soft = image::imageops::blur(&sharp, 2.0);
        let enc = |i: &RgbaImage| crate::image::encode_rgba(i, Format::Jpg, 90, "#fff").unwrap();
        let (a, b) = (print(&enc(&sharp)).unwrap(), print(&enc(&soft)).unwrap());
        let d = (u64::from_str_radix(&a.hash, 16).unwrap()
            ^ u64::from_str_radix(&b.hash, 16).unwrap())
        .count_ones();
        assert!(
            d <= 10,
            "a blurred copy is still a lookalike ({d} bits apart)"
        );
        assert!(a.sharp > b.sharp * 2.0, "{} vs {}", a.sharp, b.sharp);
        assert_eq!((a.w, a.h), (300, 200));
        let mut pages = vec![
            ("c/page10.jpg".to_string(), PathBuf::new(), 1),
            ("c/page2.jpg".to_string(), PathBuf::new(), 1),
            ("c/.thumb.jpg".to_string(), PathBuf::new(), 1),
            ("c/info.txt".to_string(), PathBuf::new(), 1),
            ("c/Page1.png".to_string(), PathBuf::new(), 1),
        ];
        pages.rotate_left(1);
        let order: Vec<String> = comic_pages(&pages).into_iter().map(|p| p.0).collect();
        assert_eq!(order, ["c/Page1.png", "c/page2.jpg", "c/page10.jpg"]);
    }

    #[test]
    fn takeout_photos_get_their_dates_and_places_back() {
        assert_eq!(json_target("IMG_1.jpg.json").as_deref(), Some("IMG_1.jpg"));
        assert_eq!(
            json_target("IMG_1.jpg.supplemental-metadata.json").as_deref(),
            Some("IMG_1.jpg")
        );
        assert_eq!(
            json_target("IMG_1.jpg.supplemental-metad(1).json").as_deref(),
            Some("IMG_1(1).jpg")
        );
        assert_eq!(
            json_target("IMG_1.jpg(2).json").as_deref(),
            Some("IMG_1(2).jpg")
        );
        let json = br#"{"title":"IMG_1.jpg","photoTakenTime":{"timestamp":"1625410931"},
            "geoData":{"latitude":19.07,"longitude":72.87,"altitude":14.0}}"#;
        let plain = br#"{"title":"VID_2.mp4","photoTakenTime":{"timestamp":"1625410931"},"geoData":{"latitude":0.0,"longitude":0.0}}"#;
        let dir = std::env::temp_dir().join(format!("takeout-test-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("out")).unwrap();
        let zip_path = dir.join("takeout-001.zip");
        {
            let mut z = zip::ZipWriter::new(File::create(&zip_path).unwrap());
            let opt = zip::write::SimpleFileOptions::default();
            for (n, b) in [
                ("Takeout/Google Photos/Trip/IMG_1.jpg", jpeg(40, 30)),
                ("Takeout/Google Photos/Trip/IMG_1-edited.jpg", jpeg(40, 30)),
                (
                    "Takeout/Google Photos/Trip/IMG_1.jpg.supplemental-metadata.json",
                    json.to_vec(),
                ),
                ("Takeout/Google Photos/Trip/VID_2.mp4", mp4()),
                ("Takeout/Google Photos/Trip/VID_2.mp4.json", plain.to_vec()),
                (
                    "Takeout/Google Photos/Trip/metadata.json",
                    b"{\"title\":\"Trip\"}".to_vec(),
                ),
                ("Takeout/archive_browser.html", b"<html>".to_vec()),
            ] {
                z.start_file(n, opt).unwrap();
                z.write_all(&b).unwrap();
            }
            z.finish().unwrap();
        }
        let o = TakeoutOpts {
            tz_minutes: 330,
            date_names: true,
        };
        let (files, report) = takeout(
            vec![("takeout-001.zip".into(), File::open(&zip_path).unwrap())],
            &dir.join("out"),
            &o,
            &AtomicBool::new(false),
            |_, _| {},
        )
        .unwrap();
        let names: Vec<&str> = files.iter().map(|f| f.0.as_str()).collect();
        assert_eq!(
            names,
            [
                "Trip/2021-07-04 20.32.11 IMG_1.jpg",
                "Trip/2021-07-04 20.32.11 IMG_1-edited.jpg",
                "Trip/2021-07-04 20.32.11 VID_2.mp4",
            ],
            "{report}"
        );
        let photo = std::fs::read(&files[0].1).unwrap();
        let t = &photo[12..];
        assert!(
            t.windows(19).any(|w| w == b"2021:07:04 20:32:11"),
            "local time written"
        );
        assert!(t.windows(6).any(|w| w == b"+05:30"));
        assert!(t.windows(2).any(|w| w == b"N\0"), "the place is written");
        crate::image::decode(&photo).expect("the photo still opens");
        let video = std::fs::read(&files[2].1).unwrap();
        let (s, _) = find_box(&video, b"moov").unwrap();
        let mvhd = find_box(&video[s..], b"mvhd").unwrap().0 + s;
        let when = u32::from_be_bytes(video[mvhd + 4..mvhd + 8].try_into().unwrap());
        assert_eq!(
            i64::from(when) - MAC_EPOCH,
            1_625_410_931,
            "the video's date, in UTC as MP4 keeps it"
        );
        assert!(
            report.starts_with("3 photos and videos. 3 now carry the date"),
            "{report}"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
