//! Things laid on top of a photo: a picture the app drew (text, a logo, a frame), placed by anchor and scaled to the
//! photo, and the film-camera date stamp in orange seven-segment digits, read from the photo's EXIF.

use std::io::Cursor;

use base64::Engine as _;
use image::{ImageDecoder, ImageReader, Rgba, RgbaImage, imageops};

use crate::Error;
use crate::image::resize_lanczos;

fn user(m: &str) -> Error {
    Error::User(m.into())
}

/// Where on the frame: t/b for top/bottom, l/r for left/right, "center" for the middle.
fn place(anchor: &str, (fw, fh): (u32, u32), (sw, sh): (u32, u32), margin: u32) -> (i64, i64) {
    let (fw, fh, sw, sh, m) = (fw as i64, fh as i64, sw as i64, sh as i64, margin as i64);
    let x = if anchor.contains('l') && anchor != "center" {
        m
    } else if anchor.contains('r') && anchor != "center" {
        fw - sw - m
    } else {
        (fw - sw) / 2
    };
    let y = if anchor.starts_with('t') {
        m
    } else if anchor.starts_with('b') {
        fh - sh - m
    } else {
        (fh - sh) / 2
    };
    (x, y)
}

fn fade(mut s: RgbaImage, opacity: f32) -> RgbaImage {
    let o = opacity.clamp(0.0, 1.0);
    if o < 1.0 {
        s.pixels_mut()
            .for_each(|p| p[3] = (p[3] as f32 * o).round() as u8);
    }
    s
}

pub struct StampOpts<'a> {
    /// The PNG, base64.
    pub png: &'a str,
    pub anchor: &'a str,
    /// Its width as a fraction of the photo's width.
    pub width: f32,
    /// Gap to the edge, as a fraction of the photo's shorter side.
    pub margin: f32,
    pub opacity: f32,
    /// Repeat it over the whole photo, with this much room between copies (a fraction of its width).
    pub tile: Option<f32>,
}

/// Lays the app's picture on the photo.
pub fn stamp(mut img: RgbaImage, o: &StampOpts) -> Result<RgbaImage, Error> {
    let raw = base64::engine::general_purpose::STANDARD
        .decode(o.png.trim_start_matches("data:image/png;base64,"))
        .map_err(|_| user("The overlay picture is damaged."))?;
    let s = image::load_from_memory_with_format(&raw, image::ImageFormat::Png)
        .map_err(|_| user("The overlay picture is damaged."))?
        .to_rgba8();
    if s.width() == 0 || s.height() == 0 {
        return Ok(img);
    }
    let (w, h) = img.dimensions();
    let sw = ((w as f32 * o.width.clamp(0.01, 1.0)).round() as u32).max(1);
    let sh =
        ((sw as f64 * s.height() as f64 / s.width() as f64).round() as u32).clamp(1, h.max(1) * 2);
    let s = fade(resize_lanczos(&s, None, sw, sh)?, o.opacity);
    let margin = (w.min(h) as f32 * o.margin.clamp(0.0, 0.4)).round() as u32;
    match o.tile {
        Some(gap) => {
            let step_x = (sw as f32 * (1.0 + gap.clamp(0.0, 4.0))).max(1.0) as i64;
            let step_y = (sh as f32 * (1.0 + gap.clamp(0.0, 4.0) * 2.0)).max(1.0) as i64;
            let mut row = 0i64;
            let mut y = -(sh as i64) / 2;
            while y < h as i64 {
                // Every other row shifts half a step, like bricks.
                let mut x = -(step_x / 2) * (row % 2) - sw as i64 / 4;
                while x < w as i64 {
                    imageops::overlay(&mut img, &s, x, y);
                    x += step_x;
                }
                y += step_y;
                row += 1;
            }
        }
        None => {
            let (x, y) = place(o.anchor, (w, h), (sw, sh), margin);
            imageops::overlay(&mut img, &s, x, y);
        }
    }
    Ok(img)
}

// Seven-segment digits: a b c d e f g, clockwise from the top, g in the middle.
const SEGS: [u8; 10] = [
    0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110, 0b1101101, 0b1111101, 0b0000111,
    0b1111111, 0b1101111,
];

/// Draws text of digits, spaces, "'" , "-", "." and ":" in seven-segment cells `h` pixels tall.
pub fn seven_segment(text: &str, h: u32, color: [u8; 3]) -> RgbaImage {
    let h = h.max(10);
    let cw = (h as f32 * 0.55) as u32;
    let t = (h as f32 * 0.14).max(2.0) as u32;
    let gap = (h as f32 * 0.18) as u32;
    let narrow = (h as f32 * 0.25) as u32;
    let width: u32 = text
        .chars()
        .map(|c| if c.is_ascii_digit() || c == '-' { cw } else { narrow } + gap)
        .sum::<u32>()
        .max(1);
    let mut img = RgbaImage::new(width + t * 2, h + t * 2);
    let ink = Rgba([color[0], color[1], color[2], 255]);
    let bar = |img: &mut RgbaImage, x: u32, y: u32, w: u32, hh: u32| {
        for yy in y..(y + hh).min(img.height()) {
            for xx in x..(x + w).min(img.width()) {
                img.put_pixel(xx, yy, ink);
            }
        }
    };
    let mut x = t;
    let (top, mid, bot) = (t, t + (h - t) / 2, t + h - t);
    for c in text.chars() {
        match c {
            '0'..='9' => {
                let m = SEGS[c as usize - '0' as usize];
                let (l, r) = (x, x + cw - t);
                let half = (h - t) / 2;
                let on = |k: u8| m >> k & 1 == 1;
                if on(0) {
                    bar(&mut img, l + t, top, cw - 2 * t, t);
                }
                if on(1) {
                    bar(&mut img, r, top + t / 2, t, half);
                }
                if on(2) {
                    bar(&mut img, r, mid + t / 2, t, half);
                }
                if on(3) {
                    bar(&mut img, l + t, bot - t, cw - 2 * t, t);
                }
                if on(4) {
                    bar(&mut img, l, mid + t / 2, t, half);
                }
                if on(5) {
                    bar(&mut img, l, top + t / 2, t, half);
                }
                if on(6) {
                    bar(&mut img, l + t, mid, cw - 2 * t, t);
                }
                x += cw + gap;
            }
            '-' => {
                bar(&mut img, x + t, mid, cw - 2 * t, t);
                x += cw + gap;
            }
            '\'' => {
                bar(&mut img, x + narrow / 2 - t / 2, top, t, h / 4);
                x += narrow + gap;
            }
            '.' => {
                bar(&mut img, x + narrow / 2 - t / 2, bot - t, t, t);
                x += narrow + gap;
            }
            ':' => {
                bar(&mut img, x + narrow / 2 - t / 2, top + h / 4, t, t);
                bar(&mut img, x + narrow / 2 - t / 2, top + h * 3 / 5, t, t);
                x += narrow + gap;
            }
            _ => x += narrow + gap,
        }
    }
    img
}

/// The date a photo was taken, from EXIF (DateTimeOriginal, else DateTime), as (year, month, day).
pub fn exif_date(bytes: &[u8]) -> Option<(u32, u32, u32)> {
    let mut dec = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?
        .into_decoder()
        .ok()?;
    let tiff = dec.exif_metadata().ok()??;
    let le = tiff.get(..2)? == b"II";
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
            let a = [x[0], x[1], x[2], x[3]];
            if le {
                u32::from_le_bytes(a)
            } else {
                u32::from_be_bytes(a)
            }
        })
    };
    let find = |ifd: usize, tag: u16| -> Option<usize> {
        let n = u16_at(ifd)? as usize;
        (0..n.min(512)).find_map(|k| {
            let e = ifd + 2 + k * 12;
            (u16_at(e)? == tag).then_some(e)
        })
    };
    let text_at = |e: usize| -> Option<(u32, u32, u32)> {
        let off = u32_at(e + 8)? as usize;
        let s = std::str::from_utf8(tiff.get(off..off + 10)?).ok()?;
        let p: Vec<u32> = s
            .split(':')
            .map(|x| x.trim().parse().ok())
            .collect::<Option<_>>()?;
        (p.len() == 3 && p[0] > 1900 && (1..=12).contains(&p[1]) && (1..=31).contains(&p[2]))
            .then(|| (p[0], p[1], p[2]))
    };
    let ifd0 = u32_at(4)? as usize;
    let from_exif = find(ifd0, 0x8769)
        .and_then(|e| u32_at(e + 8))
        .and_then(|sub| find(sub as usize, 0x9003))
        .and_then(text_at);
    from_exif.or_else(|| find(ifd0, 0x0132).and_then(text_at))
}

/// The date as a film camera printed it: "'26 12 13", "12 13 '26" or "13 12 '26"; "iso" gives 2026-12-13.
pub fn date_text((y, m, d): (u32, u32, u32), order: &str) -> String {
    let yy = format!("'{:02}", y % 100);
    match order {
        "mdy" => format!("{m:2} {d:2} {yy}"),
        "dmy" => format!("{d:2} {m:2} {yy}"),
        "iso" => format!("{y}-{m:02}-{d:02}"),
        _ => format!("{yy} {m:2} {d:2}"),
    }
}

/// The orange date stamp, with a soft glow, in the corner of the photo.
pub fn date_stamp(
    mut img: RgbaImage,
    text: &str,
    size: f32,
    color: [u8; 3],
    anchor: &str,
) -> RgbaImage {
    let (w, h) = img.dimensions();
    let dh = ((w.min(h) as f32 * size.clamp(0.01, 0.2)).round() as u32).max(10);
    let digits = seven_segment(text, dh, color);
    // The glow: the digits blurred, at half strength, under the sharp ones.
    let pad = dh / 3;
    let mut glow = RgbaImage::new(digits.width() + pad * 2, digits.height() + pad * 2);
    imageops::overlay(&mut glow, &digits, pad as i64, pad as i64);
    let mut glow = imageops::blur(&glow, dh as f32 / 10.0);
    glow.pixels_mut().for_each(|p| p[3] /= 2);
    imageops::overlay(&mut glow, &digits, pad as i64, pad as i64);
    let margin = (w.min(h) as f32 * 0.04) as u32;
    let (x, y) = place(
        anchor,
        (w, h),
        glow.dimensions(),
        margin.saturating_sub(pad),
    );
    imageops::overlay(&mut img, &glow, x, y);
    img
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png_b64(img: &RgbaImage) -> String {
        let mut b = Vec::new();
        img.write_to(&mut Cursor::new(&mut b), image::ImageFormat::Png)
            .unwrap();
        base64::engine::general_purpose::STANDARD.encode(b)
    }

    #[test]
    fn stamp_lands_in_its_corner_at_its_width() {
        let photo = RgbaImage::from_pixel(400, 300, Rgba([255, 255, 255, 255]));
        let mark = RgbaImage::from_pixel(100, 50, Rgba([255, 0, 0, 255]));
        let o = StampOpts {
            png: &png_b64(&mark),
            anchor: "br",
            width: 0.25,
            margin: 0.0,
            opacity: 1.0,
            tile: None,
        };
        let out = stamp(photo.clone(), &o).unwrap();
        // 25% of 400 = 100 px wide, 50 tall, flush in the bottom right.
        assert_eq!(out.get_pixel(350, 275)[1], 0);
        assert_eq!(out.get_pixel(290, 275)[1], 255);
        assert_eq!(out.get_pixel(350, 240)[1], 255);
        let half = stamp(photo.clone(), &StampOpts { opacity: 0.5, ..o }).unwrap();
        assert!((120..=135).contains(&half.get_pixel(350, 275)[1]));
        let tiled = stamp(
            photo,
            &StampOpts {
                tile: Some(0.5),
                ..o
            },
        )
        .unwrap();
        let red = tiled.pixels().filter(|p| p[1] == 0).count();
        assert!(
            red > 400 * 300 / 8,
            "tiling covers a good part of the photo ({red})"
        );
        assert!(stamp(RgbaImage::new(10, 10), &StampOpts { png: "nope", ..o }).is_err());
    }

    #[test]
    fn seven_segment_eight_lights_every_bar_and_one_only_two() {
        let ink = |t: &str| {
            seven_segment(t, 40, [255, 140, 30])
                .pixels()
                .filter(|p| p[3] > 0)
                .count()
        };
        assert!(ink("8") > ink("1") * 3);
        // 8 is 0 plus the middle bar, which is the same bar as "-".
        assert_eq!(ink("8"), ink("0") + ink("-"));
        assert_eq!(date_text((2026, 7, 4), "ymd"), "'26  7  4");
        assert_eq!(date_text((2026, 7, 4), "iso"), "2026-07-04");
        assert_eq!(date_text((1998, 12, 31), "dmy"), "31 12 '98");
    }

    #[test]
    fn exif_date_is_read_from_the_exif_block() {
        // A JPEG with an APP1 EXIF block: IFD0 holding DateTime only.
        let mut tiff = b"II*\0\x08\0\0\0".to_vec();
        tiff.extend_from_slice(&1u16.to_le_bytes());
        tiff.extend_from_slice(&0x0132u16.to_le_bytes());
        tiff.extend_from_slice(&2u16.to_le_bytes());
        tiff.extend_from_slice(&20u32.to_le_bytes());
        tiff.extend_from_slice(&26u32.to_le_bytes());
        tiff.extend_from_slice(&0u32.to_le_bytes());
        tiff.extend_from_slice(b"2024:02:29 10:11:12\0");
        let mut bytes = Vec::new();
        image::DynamicImage::ImageRgba8(RgbaImage::from_pixel(8, 8, Rgba([9, 9, 9, 255])))
            .to_rgb8()
            .write_to(&mut Cursor::new(&mut bytes), image::ImageFormat::Jpeg)
            .unwrap();
        let mut app1 = vec![0xFF, 0xE1];
        app1.extend_from_slice(&((tiff.len() + 8) as u16).to_be_bytes());
        app1.extend_from_slice(b"Exif\0\0");
        app1.extend_from_slice(&tiff);
        bytes.splice(2..2, app1);
        assert_eq!(exif_date(&bytes), Some((2024, 2, 29)));
        assert_eq!(exif_date(b"not a photo"), None);
    }
}
