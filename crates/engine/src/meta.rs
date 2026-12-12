//! Lossless metadata removal: the pixels' bytes are copied as they are, only the metadata blocks go.
//! JPEG keeps its orientation (as a one-tag EXIF block), and the color profile unless asked to drop it.

use crate::Error;

fn be16(b: &[u8], o: usize) -> usize {
    ((b[o] as usize) << 8) | b[o + 1] as usize
}

/// The EXIF orientation (1–8) in a TIFF block, if set.
fn orientation(tiff: &[u8]) -> Option<u16> {
    if tiff.len() < 8 {
        return None;
    }
    let le = &tiff[..2] == b"II";
    let u16_at = |o: usize| {
        tiff.get(o..o + 2).map(|x| {
            if le {
                u16::from_le_bytes([x[0], x[1]])
            } else {
                u16::from_be_bytes([x[0], x[1]])
            }
        })
    };
    let u32_at = |o: usize| {
        tiff.get(o..o + 4).map(|x| {
            if le {
                u32::from_le_bytes([x[0], x[1], x[2], x[3]])
            } else {
                u32::from_be_bytes([x[0], x[1], x[2], x[3]])
            }
        })
    };
    let ifd = u32_at(4)? as usize;
    let n = u16_at(ifd)? as usize;
    (0..n)
        .find_map(|k| {
            let e = ifd + 2 + k * 12;
            (u16_at(e)? == 0x0112).then(|| u16_at(e + 8)).flatten()
        })
        .filter(|v| (2..=8).contains(v))
}

fn orientation_app1(v: u16) -> Vec<u8> {
    let mut b = vec![0xFF, 0xE1, 0, 34];
    b.extend_from_slice(b"Exif\0\0MM\0\x2a\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01");
    b.extend_from_slice(&v.to_be_bytes());
    b.extend_from_slice(&[0, 0, 0, 0, 0, 0]);
    b
}

pub fn strip_jpeg(b: &[u8], keep_icc: bool) -> Result<Vec<u8>, Error> {
    let bad = || Error::User("This JPEG is damaged.".into());
    let mut out = vec![0xFF, 0xD8];
    let mut p = 2;
    let mut orient = None;
    loop {
        if p + 4 > b.len() || b[p] != 0xFF {
            return Err(bad());
        }
        let m = b[p + 1];
        if m == 0xFF {
            p += 1;
            continue;
        }
        if m == 0xDA {
            // Start of scan: the image data and everything after it is copied as is.
            if let Some(v) = orient {
                let at = if out.len() > 2 && out[3] == 0xE0 {
                    2 + 2 + be16(&out, 4)
                } else {
                    2
                };
                out.splice(at..at, orientation_app1(v));
            }
            out.extend_from_slice(&b[p..]);
            return Ok(out);
        }
        if m == 0xD9 {
            return Err(bad());
        }
        let len = be16(b, p + 2);
        let end = p + 2 + len;
        if len < 2 || end > b.len() {
            return Err(bad());
        }
        let body = &b[p + 4..end];
        let keep = match m {
            0xE0 => body.starts_with(b"JFIF\0"),
            0xE1 => {
                if body.starts_with(b"Exif\0\0") {
                    orient = orient.or_else(|| orientation(&body[6..]));
                }
                false
            }
            0xE2 => keep_icc && body.starts_with(b"ICC_PROFILE\0"),
            // Adobe APP14 says how colors are stored; without it some CMYK JPEGs come out wrong.
            0xEE => body.starts_with(b"Adobe"),
            0xE3..=0xED | 0xEF | 0xFE => false,
            _ => true,
        };
        if keep {
            out.extend_from_slice(&b[p..end]);
        }
        p = end;
    }
}

pub fn strip_png(b: &[u8], keep_icc: bool) -> Result<Vec<u8>, Error> {
    let mut out = b[..8].to_vec();
    let mut p = 8;
    while p + 12 <= b.len() {
        let len = u32::from_be_bytes([b[p], b[p + 1], b[p + 2], b[p + 3]]) as usize;
        let end = p + 12 + len;
        if end > b.len() {
            return Err(Error::User("This PNG is damaged.".into()));
        }
        let kind = &b[p + 4..p + 8];
        let drop = matches!(kind, b"tEXt" | b"iTXt" | b"zTXt" | b"eXIf" | b"tIME")
            || (!keep_icc && kind == b"iCCP");
        if !drop {
            out.extend_from_slice(&b[p..end]);
        }
        p = end;
        if kind == b"IEND" {
            return Ok(out);
        }
    }
    Err(Error::User("This PNG is cut short.".into()))
}

pub fn strip_webp(b: &[u8], keep_icc: bool) -> Result<Vec<u8>, Error> {
    let mut out = b[..12].to_vec();
    let mut p = 12;
    while p + 8 <= b.len() {
        let len = u32::from_le_bytes([b[p + 4], b[p + 5], b[p + 6], b[p + 7]]) as usize;
        let end = (p + 8 + len + (len & 1)).min(b.len());
        if p + 8 + len > b.len() {
            return Err(Error::User("This WebP is damaged.".into()));
        }
        let kind = &b[p..p + 4];
        if !(kind == b"EXIF" || kind == b"XMP " || (!keep_icc && kind == b"ICCP")) {
            let at = out.len();
            out.extend_from_slice(&b[p..end]);
            if kind == b"VP8X" && len >= 1 {
                // Flags: clear EXIF (0x08) and XMP (0x04), and ICC (0x20) when it goes.
                out[at + 8] &= !(0x08 | 0x04 | if keep_icc { 0 } else { 0x20 });
            }
        }
        p = end;
    }
    let size = (out.len() - 8) as u32;
    out[4..8].copy_from_slice(&size.to_le_bytes());
    Ok(out)
}

/// Strips a JPEG, PNG or WebP; anything else is refused.
pub fn strip(b: &[u8], keep_icc: bool) -> Result<(Vec<u8>, &'static str), Error> {
    if b.starts_with(&[0xFF, 0xD8]) {
        Ok((strip_jpeg(b, keep_icc)?, "jpg"))
    } else if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        Ok((strip_png(b, keep_icc)?, "png"))
    } else if b.len() >= 12 && &b[..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        Ok((strip_webp(b, keep_icc)?, "webp"))
    } else {
        Err(Error::User("Not a photo. Pick JPG, PNG or WebP.".into()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgb, RgbImage};
    use std::io::Cursor;

    fn jpeg() -> Vec<u8> {
        let mut c = Cursor::new(Vec::new());
        RgbImage::from_fn(16, 8, |x, y| Rgb([(x * 16) as u8, (y * 30) as u8, 90]))
            .write_to(&mut c, ImageFormat::Jpeg)
            .unwrap();
        c.into_inner()
    }

    fn insert_after_soi(j: &[u8], seg: &[u8]) -> Vec<u8> {
        let mut v = j[..2].to_vec();
        v.extend_from_slice(seg);
        v.extend_from_slice(&j[2..]);
        v
    }

    #[test]
    fn jpeg_loses_gps_and_comments_but_keeps_pixels_and_orientation() {
        let src = jpeg();
        // EXIF with orientation 6 and a fake GPS pointer, plus a comment with a name in it.
        let tiff: [u8; 38] = [
            b'M', b'M', 0, 42, 0, 0, 0, 8, 0, 2, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0x88,
            0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0,
        ];
        let mut app1 = vec![0xFF, 0xE1];
        app1.extend_from_slice(&((2 + 6 + tiff.len()) as u16).to_be_bytes());
        app1.extend_from_slice(b"Exif\0\0");
        app1.extend_from_slice(&tiff);
        let com = [
            0xFF, 0xFE, 0, 12, b'A', b's', b'h', b'a', b' ', b'R', b'a', b'o', b'!', b'!',
        ];
        let tagged = insert_after_soi(&insert_after_soi(&src, &app1), &com);
        let out = strip(&tagged, true).unwrap().0;
        assert!(!out.windows(4).any(|w| w == b"Asha"));
        assert!(!out.windows(2).any(|w| w == [0x88, 0x25]));
        assert_eq!(
            orientation(&out[out.windows(6).position(|w| w == b"Exif\0\0").unwrap() + 6..]),
            Some(6)
        );
        let a = image::load_from_memory(&src).unwrap().to_rgb8();
        let b = crate::image::decode(&out).unwrap().to_rgb8();
        // Same pixels, turned by the kept orientation (16×8 becomes 8×16).
        assert_eq!((b.width(), b.height()), (8, 16));
        assert_eq!(image::imageops::rotate90(&a), b);
        // Stripping again changes nothing.
        assert_eq!(strip(&out, true).unwrap().0, out);
    }

    #[test]
    fn png_text_chunks_go() {
        let mut c = Cursor::new(Vec::new());
        RgbImage::from_pixel(4, 4, Rgb([1, 2, 3]))
            .write_to(&mut c, ImageFormat::Png)
            .unwrap();
        let png = c.into_inner();
        let text = b"Author\0Asha";
        let mut chunk = (text.len() as u32).to_be_bytes().to_vec();
        chunk.extend_from_slice(b"tEXt");
        chunk.extend_from_slice(text);
        chunk.extend_from_slice(&[0, 0, 0, 0]);
        let mut tagged = png[..33].to_vec();
        tagged.extend_from_slice(&chunk);
        tagged.extend_from_slice(&png[33..]);
        let out = strip(&tagged, true).unwrap().0;
        assert_eq!(out, png);
    }

    #[test]
    fn junk_is_refused() {
        assert!(matches!(strip(b"hello", true), Err(Error::User(_))));
        assert!(matches!(
            strip(&[0xFF, 0xD8, 0xFF], true),
            Err(Error::User(_))
        ));
    }
}
