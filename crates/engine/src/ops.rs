//! Photo edits as a list of steps. Nearly every one-photo-in, one-photo-out tool (filters, colour, geometry,
//! keying, format, DPI, a size target) is a `Pipeline`; the tool only chooses the steps. Sizes are relative
//! (percent of the shorter side, fractions of the frame), so one setting suits a whole batch of different photos.

use image::{ImageFormat, Rgba, RgbaImage, imageops};
use serde::Deserialize;

use crate::image::{Format, decode, encode_rgba, hex_rgb, resize_lanczos as resize_rgba};
use crate::{Error, frame, ops2, stamp};

/// RGBA working copies are 4 bytes a pixel; above this a phone may kill the app, so the job refuses instead.
const MAX_PIXELS: u64 = 64 << 20;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Fit {
    /// Inside the box, aspect kept (0 frees a side).
    #[default]
    Fit,
    /// Exactly the box, stretched.
    Exact,
    /// Fills the box, the overflow cropped from the centre.
    Cover,
    /// By a percentage.
    Percent,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Focus {
    #[default]
    Center,
    Top,
    Bottom,
    Left,
    Right,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Cvd {
    Protanopia,
    Deuteranopia,
    Tritanopia,
    Achromatopsia,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Op {
    Resize {
        width: u32,
        height: u32,
        #[serde(default)]
        fit: Fit,
        #[serde(default)]
        percent: f32,
        #[serde(default)]
        enlarge: bool,
    },
    /// Fractions of the frame, 0–1.
    Crop {
        x: f32,
        y: f32,
        w: f32,
        h: f32,
    },
    /// The largest box of this shape.
    Ratio {
        w: f32,
        h: f32,
        #[serde(default)]
        focus: Focus,
    },
    Rotate {
        deg: f32,
    },
    Flip {
        h: bool,
        v: bool,
    },
    /// Size in percent of the shorter side.
    Border {
        size: f32,
        color: String,
    },
    Round {
        radius: f32,
    },
    Circle,
    Gray,
    Sepia {
        amount: f32,
    },
    Invert,
    /// Each −1 to 1.
    Adjust {
        brightness: f32,
        contrast: f32,
        saturation: f32,
    },
    Hue {
        deg: f32,
    },
    Gamma {
        gamma: f32,
    },
    Posterize {
        levels: u8,
    },
    Threshold {
        level: u8,
    },
    Solarize {
        level: u8,
    },
    Duotone {
        dark: String,
        light: String,
    },
    Colorize {
        color: String,
        amount: f32,
    },
    Vignette {
        amount: f32,
    },
    Grain {
        amount: f32,
    },
    /// Radius in percent of the shorter side.
    Blur {
        radius: f32,
    },
    Sharpen {
        amount: f32,
    },
    Emboss,
    Edges,
    Sketch,
    Pixelate {
        size: f32,
    },
    Halftone {
        size: f32,
    },
    ColorBlind {
        kind: Cvd,
    },
    Replace {
        from: String,
        to: String,
        tolerance: f32,
    },
    /// Makes one colour transparent (backgrounds, green screens).
    KeyOut {
        color: String,
        tolerance: f32,
        #[serde(default)]
        soft: f32,
        #[serde(default)]
        despill: bool,
    },
    /// Keeps dark ink (a signature) and makes the paper transparent.
    Ink {
        level: u8,
        #[serde(default)]
        color: String,
    },
    AutoLevels,
    Denoise {
        strength: u8,
    },
    Lut {
        cube: String,
        #[serde(default = "one")]
        amount: f32,
    },
    Palette {
        colors: u16,
    },
    /// Runs `ops` on one box (fractions of the frame) and pastes the result back.
    Region {
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        ops: Vec<Op>,
    },
    /// One flat colour over the whole frame (inside a Region: a redaction box).
    Fill {
        color: String,
    },
    /// Fills a box from the pixels around it.
    Inpaint {
        x: f32,
        y: f32,
        w: f32,
        h: f32,
    },
    /// Four corners, fractions, clockwise from top left, pulled out to a rectangle.
    Perspective {
        corners: [[f32; 2]; 4],
    },
    Seamless,
    /// As made, red-blind, green-blind and blue-blind in a 2×2 sheet.
    CvdSheet,
    /// A PNG the app drew (text, a logo), base64, scaled to `width` of the photo and laid at `anchor`.
    Stamp {
        png: String,
        #[serde(default = "center")]
        anchor: String,
        width: f32,
        #[serde(default)]
        margin: f32,
        #[serde(default = "one")]
        opacity: f32,
        /// Repeat over the whole photo with this much room between copies.
        #[serde(default)]
        tile: Option<f32>,
    },
    /// Adds bands round the photo, each a fraction of its width (a caption bar, a polaroid edge).
    Pad {
        #[serde(default)]
        top: f32,
        #[serde(default)]
        right: f32,
        #[serde(default)]
        bottom: f32,
        #[serde(default)]
        left: f32,
        color: String,
    },
    /// A browser, macOS or Windows window, a phone or a laptop round the screenshot.
    Frame {
        kind: String,
        #[serde(default)]
        dark: bool,
        #[serde(default)]
        bg: String,
        #[serde(default)]
        pad: f32,
        #[serde(default)]
        shadow: bool,
        /// Address or window title, a PNG (base64) drawn by the app.
        #[serde(default)]
        label: String,
        /// Backdrop shape, width/height; 0 keeps it snug.
        #[serde(default)]
        ratio: f32,
    },
    /// The orange film-camera date. `date` is filled from the photo's EXIF when left empty.
    DateStamp {
        #[serde(default)]
        date: String,
        #[serde(default)]
        order: String,
        #[serde(default = "orange")]
        color: String,
        #[serde(default = "date_size")]
        size: f32,
        #[serde(default = "br")]
        anchor: String,
    },
}

fn center() -> String {
    "center".into()
}
fn br() -> String {
    "br".into()
}
fn orange() -> String {
    "#ff8c1a".into()
}
fn date_size() -> f32 {
    0.045
}

fn one() -> f32 {
    1.0
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OutFormat {
    /// The input's own format (BMP, GIF, ICO and TIFF inputs come out as PNG unless asked).
    #[default]
    Same,
    Jpg,
    Png,
    Webp,
    Bmp,
    Gif,
    Ico,
    Tiff,
    Avif,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pipeline {
    pub ops: Vec<Op>,
    #[serde(default)]
    pub format: OutFormat,
    #[serde(default = "q80")]
    pub quality: u8,
    /// Behind transparency when the output has none (JPEG, BMP).
    #[serde(default)]
    pub bg: String,
    /// Written into JPEG (JFIF) and PNG (pHYs); 0 leaves the default.
    #[serde(default)]
    pub dpi: u32,
    /// Largest file in KB for JPEG and WebP: quality steps down, then the size, until it fits. 0 = no target.
    #[serde(default)]
    pub target_kb: u32,
}

fn q80() -> u8 {
    80
}

pub struct Output {
    pub bytes: Vec<u8>,
    pub format: Format,
    pub width: u32,
    pub height: u32,
    /// False when a size target couldn't be met even at the smallest setting.
    pub met: bool,
}

fn user(m: &str) -> Error {
    Error::User(m.into())
}

/// Runs the steps on one photo and encodes it.
pub fn run(bytes: &[u8], p: &Pipeline) -> Result<Output, Error> {
    let src = decode(bytes)?;
    if src.width() as u64 * src.height() as u64 > MAX_PIXELS {
        return Err(user(
            "This photo has too many pixels to edit on a phone (the limit is 67 megapixels). Shrink it first with Image Resizer.",
        ));
    }
    let input = image::guess_format(bytes).ok();
    let mut img = src.to_rgba8();
    drop(src);
    for op in &p.ops {
        if let Op::DateStamp {
            date,
            order,
            color: c,
            size,
            anchor,
        } = op
        {
            // The text comes from this photo's own EXIF date unless one was typed.
            let text = match (date.trim(), stamp::exif_date(bytes)) {
                ("", Some(d)) => stamp::date_text(d, order),
                ("", None) => String::new(),
                (typed, _) => typed.to_string(),
            };
            let filled = Op::DateStamp {
                date: text,
                order: order.clone(),
                color: c.clone(),
                size: *size,
                anchor: anchor.clone(),
            };
            img = apply(img, &filled)?;
            continue;
        }
        img = apply(img, op)?;
        if img.width() as u64 * img.height() as u64 > MAX_PIXELS {
            return Err(user("The result would be too large (over 67 megapixels)."));
        }
    }
    finish(img, input, p)
}

/// The steps on an already decoded picture (for jobs that cut or lay out afterwards).
pub fn apply_ops(mut img: RgbaImage, ops: &[Op]) -> Result<RgbaImage, Error> {
    for op in ops {
        img = apply(img, op)?;
        if img.width() as u64 * img.height() as u64 > MAX_PIXELS {
            return Err(user("The result would be too large (over 67 megapixels)."));
        }
    }
    Ok(img)
}

pub fn source_format(bytes: &[u8]) -> Option<ImageFormat> {
    image::guess_format(bytes).ok()
}

/// Decoded pixels from outside the engine (Windows' own HEIC decoder). None when the size doesn't fit the bytes.
pub fn from_rgba(w: u32, h: u32, bytes: Vec<u8>) -> Option<RgbaImage> {
    RgbaImage::from_raw(w, h, bytes)
}

/// Encodes a finished picture as the pipeline says (format, quality, background, DPI, size target).
/// `input` is the source format, for `same`; None means PNG.
pub fn finish(
    mut img: RgbaImage,
    input: Option<ImageFormat>,
    p: &Pipeline,
) -> Result<Output, Error> {
    let format = match p.format {
        OutFormat::Same => match input {
            Some(ImageFormat::Jpeg) => Format::Jpg,
            Some(ImageFormat::WebP) => Format::Webp,
            _ => Format::Png,
        },
        OutFormat::Jpg => Format::Jpg,
        OutFormat::Png => Format::Png,
        OutFormat::Webp => Format::Webp,
        OutFormat::Bmp => Format::Bmp,
        OutFormat::Gif => Format::Gif,
        OutFormat::Ico => Format::Ico,
        OutFormat::Tiff => Format::Tiff,
        OutFormat::Avif => Format::Avif,
    };
    if format == Format::Ico && img.width().max(img.height()) > 256 {
        let (w, h) = crate::image::fit(img.width(), img.height(), 256);
        img = resize_rgba(&img, None, w, h)?;
    }
    let bg = if p.bg.trim().is_empty() {
        "#ffffff"
    } else {
        &p.bg
    };
    let mut bytes = encode_rgba(&img, format, p.quality, bg)?;
    let mut met = true;
    if p.target_kb > 0 && matches!(format, Format::Jpg | Format::Webp) {
        let limit = p.target_kb as usize * 1024;
        if bytes.len() > limit {
            (bytes, img, met) = to_target(img, format, bg, limit)?;
        }
    }
    if p.dpi > 0 {
        bytes = set_dpi(bytes, format, p.dpi.min(65_535));
    }
    Ok(Output {
        bytes,
        format,
        width: img.width(),
        height: img.height(),
        met,
    })
}

/// Best quality under `limit` by binary search; if quality 10 is still too big, shrink by 15% and search again.
fn to_target(
    mut img: RgbaImage,
    format: Format,
    bg: &str,
    limit: usize,
) -> Result<(Vec<u8>, RgbaImage, bool), Error> {
    for _ in 0..12 {
        let (mut lo, mut hi, mut best) = (10u8, 95u8, None);
        while lo <= hi {
            let q = lo + (hi - lo) / 2;
            let b = encode_rgba(&img, format, q, bg)?;
            if b.len() <= limit {
                best = Some(b);
                lo = q + 1;
            } else {
                hi = q - 1;
            }
        }
        if let Some(b) = best {
            return Ok((b, img, true));
        }
        if img.width().max(img.height()) <= 64 {
            break;
        }
        let (w, h) = (
            (img.width() as f64 * 0.85).round() as u32,
            (img.height() as f64 * 0.85).round() as u32,
        );
        img = resize_rgba(&img, None, w.max(1), h.max(1))?;
    }
    let b = encode_rgba(&img, format, 10, bg)?;
    Ok((b, img, false))
}

/// Pixels per inch in the JFIF header or a PNG pHYs chunk. Other formats are returned unchanged.
fn set_dpi(mut b: Vec<u8>, format: Format, dpi: u32) -> Vec<u8> {
    match format {
        Format::Jpg if b.len() > 18 && &b[6..11] == b"JFIF\0" => {
            b[13] = 1; // dots per inch
            b[14..16].copy_from_slice(&(dpi as u16).to_be_bytes());
            b[16..18].copy_from_slice(&(dpi as u16).to_be_bytes());
            b
        }
        Format::Png if b.len() > 33 => {
            let ppm = (dpi as f64 / 0.0254).round() as u32;
            let mut chunk = Vec::with_capacity(21);
            chunk.extend_from_slice(&9u32.to_be_bytes());
            let mut body = b"pHYs".to_vec();
            body.extend_from_slice(&ppm.to_be_bytes());
            body.extend_from_slice(&ppm.to_be_bytes());
            body.push(1);
            chunk.extend_from_slice(&body);
            chunk.extend_from_slice(&crc32(&body).to_be_bytes());
            // Drop any pHYs already there, then put ours straight after IHDR (8 signature + 25 IHDR bytes).
            let mut out = b[..33].to_vec();
            out.extend_from_slice(&chunk);
            let mut i = 33;
            while i + 12 <= b.len() {
                let len = u32::from_be_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]) as usize;
                let end = (i + 12 + len).min(b.len());
                if &b[i + 4..i + 8] != b"pHYs" {
                    out.extend_from_slice(&b[i..end]);
                }
                i = end;
            }
            out
        }
        _ => b,
    }
}

fn crc32(data: &[u8]) -> u32 {
    let mut c = 0xFFFF_FFFFu32;
    for &byte in data {
        c ^= byte as u32;
        for _ in 0..8 {
            c = if c & 1 != 0 {
                0xEDB8_8320 ^ (c >> 1)
            } else {
                c >> 1
            };
        }
    }
    !c
}

fn color(s: &str) -> Result<[u8; 3], Error> {
    let h = s.trim().trim_start_matches('#');
    if h.len() != 6 || u32::from_str_radix(h, 16).is_err() {
        return Err(user("A colour must look like #1a2b3c."));
    }
    Ok(hex_rgb(s))
}

#[inline]
fn luma(p: &Rgba<u8>) -> f32 {
    0.299 * p[0] as f32 + 0.587 * p[1] as f32 + 0.114 * p[2] as f32
}

#[inline]
fn clamp8(v: f32) -> u8 {
    v.round().clamp(0.0, 255.0) as u8
}

fn smoothstep(e0: f32, e1: f32, x: f32) -> f32 {
    if e1 <= e0 {
        return if x < e0 { 0.0 } else { 1.0 };
    }
    let t = ((x - e0) / (e1 - e0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Every colour channel through f(channel value, channel index); alpha kept.
fn map_rgb(mut img: RgbaImage, mut f: impl FnMut(&mut Rgba<u8>)) -> RgbaImage {
    img.pixels_mut().for_each(&mut f);
    img
}

fn lut(f: impl Fn(f32) -> f32) -> [u8; 256] {
    let mut t = [0u8; 256];
    for (i, v) in t.iter_mut().enumerate() {
        *v = clamp8(f(i as f32));
    }
    t
}

fn short(img: &RgbaImage) -> f32 {
    img.width().min(img.height()) as f32
}

fn finite(v: f32, lo: f32, hi: f32, what: &str) -> Result<f32, Error> {
    if !v.is_finite() || v < lo || v > hi {
        return Err(Error::User(format!("{what} must be from {lo} to {hi}.")));
    }
    Ok(v)
}

fn apply(img: RgbaImage, op: &Op) -> Result<RgbaImage, Error> {
    let (w, h) = img.dimensions();
    Ok(match op {
        Op::Resize {
            width,
            height,
            fit,
            percent,
            enlarge,
        } => {
            let (tw, th) = match fit {
                Fit::Percent => {
                    let s = finite(*percent, 1.0, 1000.0, "The percentage")? / 100.0;
                    ((w as f32 * s).round() as u32, (h as f32 * s).round() as u32)
                }
                Fit::Exact | Fit::Cover => {
                    if *width == 0 || *height == 0 {
                        return Err(user("Give both a width and a height."));
                    }
                    (*width, *height)
                }
                Fit::Fit => {
                    let sw = if *width > 0 {
                        *width as f64 / w as f64
                    } else {
                        f64::INFINITY
                    };
                    let sh = if *height > 0 {
                        *height as f64 / h as f64
                    } else {
                        f64::INFINITY
                    };
                    let mut s = sw.min(sh);
                    if !s.is_finite() {
                        return Err(user("Give a width, a height or both."));
                    }
                    if !enlarge {
                        s = s.min(1.0);
                    }
                    (
                        ((w as f64 * s).round() as u32).max(1),
                        ((h as f64 * s).round() as u32).max(1),
                    )
                }
            };
            let (tw, th) = (tw.max(1), th.max(1));
            if tw > 16_384 || th > 16_384 {
                return Err(user("Each side can be at most 16,384 pixels."));
            }
            if *fit == Fit::Cover {
                let (fw, fh) = (w as f64, h as f64);
                let (cw, ch) = if fw / fh > tw as f64 / th as f64 {
                    (fh * tw as f64 / th as f64, fh)
                } else {
                    (fw, fw * th as f64 / tw as f64)
                };
                resize_rgba(
                    &img,
                    Some(((fw - cw) / 2.0, (fh - ch) / 2.0, cw, ch)),
                    tw,
                    th,
                )?
            } else if (tw, th) == (w, h) {
                img
            } else {
                resize_rgba(&img, None, tw, th)?
            }
        }
        Op::Crop { x, y, w: cw, h: ch } => {
            for v in [x, y, cw, ch] {
                finite(*v, 0.0, 1.0, "A crop edge")?;
            }
            let x0 = (x * w as f32).round() as u32;
            let y0 = (y * h as f32).round() as u32;
            let x1 = ((x + cw) * w as f32).round().min(w as f32) as u32;
            let y1 = ((y + ch) * h as f32).round().min(h as f32) as u32;
            if x1 <= x0 || y1 <= y0 {
                return Err(user("The crop area is empty."));
            }
            imageops::crop_imm(&img, x0, y0, x1 - x0, y1 - y0).to_image()
        }
        Op::Ratio {
            w: rw,
            h: rh,
            focus,
        } => {
            let r =
                finite(*rw, 0.01, 1000.0, "The ratio")? / finite(*rh, 0.01, 1000.0, "The ratio")?;
            let (cw, ch) = if w as f32 / h as f32 > r {
                (((h as f32) * r).round() as u32, h)
            } else {
                (w, ((w as f32) / r).round() as u32)
            };
            let (cw, ch) = (cw.clamp(1, w), ch.clamp(1, h));
            let (x, y) = match focus {
                Focus::Center => ((w - cw) / 2, (h - ch) / 2),
                Focus::Top => ((w - cw) / 2, 0),
                Focus::Bottom => ((w - cw) / 2, h - ch),
                Focus::Left => (0, (h - ch) / 2),
                Focus::Right => (w - cw, (h - ch) / 2),
            };
            imageops::crop_imm(&img, x, y, cw, ch).to_image()
        }
        Op::Rotate { deg } => {
            let d = finite(*deg, -360.0, 360.0, "The angle")?.rem_euclid(360.0);
            if d.abs() < 1e-6 {
                img
            } else if (d - 90.0).abs() < 1e-6 {
                imageops::rotate90(&img)
            } else if (d - 180.0).abs() < 1e-6 {
                imageops::rotate180(&img)
            } else if (d - 270.0).abs() < 1e-6 {
                imageops::rotate270(&img)
            } else {
                rotate_any(&img, d)
            }
        }
        Op::Flip { h: fh, v: fv } => {
            let mut img = img;
            if *fh {
                imageops::flip_horizontal_in_place(&mut img);
            }
            if *fv {
                imageops::flip_vertical_in_place(&mut img);
            }
            img
        }
        Op::Border { size, color: c } => {
            let [r, g, b] = color(c)?;
            let px = (finite(*size, 0.0, 50.0, "The border")? / 100.0 * short(&img)).round() as u32;
            let mut out = RgbaImage::from_pixel(w + 2 * px, h + 2 * px, Rgba([r, g, b, 255]));
            imageops::overlay(&mut out, &img, px as i64, px as i64);
            out
        }
        Op::Round { radius } => {
            let r = finite(*radius, 0.0, 50.0, "The corner radius")? / 100.0 * short(&img);
            round_corners(img, r)
        }
        Op::Circle => {
            let s = w.min(h);
            let sq = imageops::crop_imm(&img, (w - s) / 2, (h - s) / 2, s, s).to_image();
            round_corners(sq, s as f32 / 2.0)
        }
        Op::Gray => map_rgb(img, |p| {
            let l = clamp8(luma(p));
            p[0] = l;
            p[1] = l;
            p[2] = l;
        }),
        Op::Sepia { amount } => {
            let a = finite(*amount, 0.0, 1.0, "The amount")?;
            map_rgb(img, |p| {
                let (r, g, b) = (p[0] as f32, p[1] as f32, p[2] as f32);
                let s = [
                    0.393 * r + 0.769 * g + 0.189 * b,
                    0.349 * r + 0.686 * g + 0.168 * b,
                    0.272 * r + 0.534 * g + 0.131 * b,
                ];
                for c in 0..3 {
                    p[c] = clamp8(p[c] as f32 * (1.0 - a) + s[c] * a);
                }
            })
        }
        Op::Invert => map_rgb(img, |p| {
            for c in 0..3 {
                p[c] = 255 - p[c];
            }
        }),
        Op::Adjust {
            brightness,
            contrast,
            saturation,
        } => {
            let b = finite(*brightness, -1.0, 1.0, "Brightness")? * 255.0;
            let k = finite(*contrast, -1.0, 1.0, "Contrast")?;
            let s = 1.0 + finite(*saturation, -1.0, 1.0, "Saturation")?;
            // −1 → flat grey, 0 → unchanged, 1 → very strong.
            let f = ((k + 1.0) * std::f32::consts::FRAC_PI_4).tan().min(20.0);
            let t = lut(|v| (v + b - 128.0) * f + 128.0);
            map_rgb(img, |p| {
                let l = luma(p);
                for c in 0..3 {
                    p[c] = t[clamp8(l + (p[c] as f32 - l) * s) as usize];
                }
            })
        }
        Op::Hue { deg } => {
            // The CSS hue-rotate() matrix: luminance stays put while hues turn.
            let a = finite(*deg, -360.0, 360.0, "The hue shift")?.to_radians();
            let (c, s) = (a.cos(), a.sin());
            let m = [
                [
                    0.213 + c * 0.787 - s * 0.213,
                    0.715 - c * 0.715 - s * 0.715,
                    0.072 - c * 0.072 + s * 0.928,
                ],
                [
                    0.213 - c * 0.213 + s * 0.143,
                    0.715 + c * 0.285 + s * 0.140,
                    0.072 - c * 0.072 - s * 0.283,
                ],
                [
                    0.213 - c * 0.213 - s * 0.787,
                    0.715 - c * 0.715 + s * 0.715,
                    0.072 + c * 0.928 + s * 0.072,
                ],
            ];
            matrix(img, m)
        }
        Op::Gamma { gamma } => {
            let g = finite(*gamma, 0.1, 10.0, "Gamma")?;
            let t = lut(|v| 255.0 * (v / 255.0).powf(1.0 / g));
            map_rgb(img, |p| (0..3).for_each(|c| p[c] = t[p[c] as usize]))
        }
        Op::Posterize { levels } => {
            let n = (*levels).clamp(2, 64) as f32 - 1.0;
            let t = lut(|v| (v / 255.0 * n).round() * 255.0 / n);
            map_rgb(img, |p| (0..3).for_each(|c| p[c] = t[p[c] as usize]))
        }
        Op::Threshold { level } => map_rgb(img, |p| {
            let v = if luma(p) >= *level as f32 { 255 } else { 0 };
            (0..3).for_each(|c| p[c] = v);
        }),
        Op::Solarize { level } => map_rgb(img, |p| {
            (0..3).for_each(|c| {
                if p[c] > *level {
                    p[c] = 255 - p[c]
                }
            })
        }),
        Op::Duotone { dark, light } => {
            let (d, l) = (color(dark)?, color(light)?);
            map_rgb(img, |p| {
                let t = luma(p) / 255.0;
                (0..3).for_each(|c| p[c] = clamp8(d[c] as f32 + (l[c] as f32 - d[c] as f32) * t));
            })
        }
        Op::Colorize { color: c, amount } => {
            let k = color(c)?;
            let a = finite(*amount, 0.0, 1.0, "The amount")?;
            map_rgb(img, |p| {
                let l = luma(p);
                for (ch, &kc) in k.iter().enumerate() {
                    let kc = kc as f32;
                    let o = if l < 128.0 {
                        2.0 * l * kc / 255.0
                    } else {
                        255.0 - 2.0 * (255.0 - l) * (255.0 - kc) / 255.0
                    };
                    p[ch] = clamp8(p[ch] as f32 * (1.0 - a) + o * a);
                }
            })
        }
        Op::Vignette { amount } => {
            let a = finite(*amount, 0.0, 1.0, "The amount")?;
            let (cx, cy) = (w as f32 / 2.0, h as f32 / 2.0);
            let mut img = img;
            for (x, y, p) in img.enumerate_pixels_mut() {
                let d = (((x as f32 + 0.5 - cx) / cx).powi(2)
                    + ((y as f32 + 0.5 - cy) / cy).powi(2))
                .sqrt()
                    / std::f32::consts::SQRT_2;
                let f = 1.0 - a * smoothstep(0.35, 1.0, d);
                (0..3).for_each(|c| p[c] = clamp8(p[c] as f32 * f));
            }
            img
        }
        Op::Grain { amount } => {
            let a = finite(*amount, 0.0, 1.0, "The amount")? * 90.0;
            let mut s = 0x9E37_79B9_7F4A_7C15u64;
            let mut rnd = move || {
                s ^= s << 13;
                s ^= s >> 7;
                s ^= s << 17;
                (s >> 40) as f32 / (1u64 << 24) as f32
            };
            map_rgb(img, |p| {
                let n = (rnd() + rnd() + rnd()) / 3.0 - 0.5;
                (0..3).for_each(|c| p[c] = clamp8(p[c] as f32 + n * a));
            })
        }
        Op::Blur { radius } => {
            let sigma = finite(*radius, 0.0, 25.0, "The blur")? / 100.0 * short(&img);
            if sigma < 0.3 {
                img
            } else {
                imageops::fast_blur(&img, sigma)
            }
        }
        Op::Sharpen { amount } => {
            let a = finite(*amount, 0.0, 5.0, "The amount")?;
            let soft = imageops::fast_blur(&img, (short(&img) / 600.0).max(1.0));
            let mut img = img;
            for (p, s) in img.pixels_mut().zip(soft.pixels()) {
                (0..3).for_each(|c| p[c] = clamp8(p[c] as f32 + a * (p[c] as f32 - s[c] as f32)));
            }
            img
        }
        Op::Emboss => {
            // A grey relief lit from the top left: the luma gradient on mid-grey.
            let g: Vec<f32> = img.pixels().map(luma).collect();
            let at = |x: i64, y: i64| {
                g[(y.clamp(0, h as i64 - 1) as u32 * w + x.clamp(0, w as i64 - 1) as u32) as usize]
            };
            RgbaImage::from_fn(w, h, |x, y| {
                let (x, y) = (x as i64, y as i64);
                let v = clamp8(
                    128.0
                        + (at(x + 1, y + 1) + at(x + 1, y) + at(x, y + 1)
                            - at(x - 1, y - 1)
                            - at(x - 1, y)
                            - at(x, y - 1))
                            * 0.6,
                );
                Rgba([v, v, v, img.get_pixel(x as u32, y as u32)[3]])
            })
        }
        Op::Edges => sobel(&img),
        Op::Sketch => {
            let gray: Vec<f32> = img.pixels().map(luma).collect();
            let inv = RgbaImage::from_fn(w, h, |x, y| {
                let v = 255 - clamp8(gray[(y * w + x) as usize]);
                Rgba([v, v, v, 255])
            });
            let soft = imageops::fast_blur(&inv, (short(&img) / 120.0).max(1.5));
            let mut out = img;
            for (i, p) in out.pixels_mut().enumerate() {
                let b = soft.as_raw()[i * 4] as f32;
                let v = clamp8((gray[i] * 255.0 / (256.0 - b)).min(255.0));
                (0..3).for_each(|c| p[c] = v);
            }
            out
        }
        Op::Pixelate { size } => {
            let block =
                ((finite(*size, 0.1, 50.0, "The block size")? / 100.0 * short(&img)).round()
                    as u32)
                    .max(2);
            pixelate(img, block)
        }
        Op::Halftone { size } => {
            let cell = ((finite(*size, 0.2, 20.0, "The dot size")? / 100.0 * short(&img)).round()
                as u32)
                .max(4);
            halftone(&img, cell)
        }
        Op::ColorBlind { kind } => color_blind(img, *kind),
        Op::Replace {
            from,
            to,
            tolerance,
        } => {
            let (f, t) = (color(from)?, color(to)?);
            let tol = finite(*tolerance, 0.0, 1.0, "The tolerance")?;
            map_rgb(img, |p| {
                let d = dist(p, f);
                let wgt = 1.0 - smoothstep(tol * 0.6, tol.max(1e-3), d);
                if wgt > 0.0 {
                    (0..3).for_each(|c| {
                        p[c] = clamp8(p[c] as f32 + (t[c] as f32 - f[c] as f32) * wgt)
                    });
                }
            })
        }
        Op::KeyOut {
            color: c,
            tolerance,
            soft,
            despill,
        } => {
            let k = color(c)?;
            let tol = finite(*tolerance, 0.0, 1.0, "The tolerance")?;
            let sf = finite(*soft, 0.0, 1.0, "The softness")?;
            let green = k[1] as i32 > k[0] as i32 + 40 && k[1] as i32 > k[2] as i32 + 40;
            map_rgb(img, |p| {
                let keep = smoothstep(tol, tol + sf.max(1e-3), dist(p, k));
                p[3] = clamp8(p[3] as f32 * keep);
                if *despill && green && p[3] > 0 {
                    let cap = p[0].max(p[2]);
                    p[1] = p[1].min(cap);
                }
            })
        }
        Op::Ink { level, color: c } => {
            let ink = if c.trim().is_empty() {
                None
            } else {
                Some(color(c)?)
            };
            let t = (*level).clamp(30, 250) as f32;
            map_rgb(img, |p| {
                let l = luma(p);
                let a = ((t - l) / (t * 0.35)).clamp(0.0, 1.0);
                p[3] = clamp8(p[3] as f32 * a);
                if let Some(k) = ink {
                    (0..3).for_each(|ch| p[ch] = k[ch]);
                }
            })
        }
        Op::AutoLevels => auto_levels(img),
        Op::Denoise { strength } => median(&img, (*strength).clamp(1, 3) as i32),
        Op::Lut { cube, amount } => {
            let a = finite(*amount, 0.0, 1.0, "The amount")?;
            let l = Cube::parse(cube)?;
            map_rgb(img, |p| {
                let o = l.at(p[0], p[1], p[2]);
                (0..3).for_each(|c| p[c] = clamp8(p[c] as f32 * (1.0 - a) + o[c] * 255.0 * a));
            })
        }
        Op::Palette { colors } => {
            let n = (*colors).clamp(2, 256) as usize;
            let nq = color_quant::NeuQuant::new(10, n, img.as_raw());
            let map = nq.color_map_rgba();
            map_rgb(img, |p| {
                let i = nq.index_of(&p.0) * 4;
                (0..3).for_each(|c| p[c] = map[i + c]);
            })
        }
        Op::Region {
            x,
            y,
            w: bw,
            h: bh,
            ops,
        } => {
            if ops.iter().any(|o| matches!(o, Op::Region { .. })) {
                return Err(user("A box can't hold another box."));
            }
            let b = ops2::boxpx(&img, *x, *y, *bw, *bh)?;
            ops2::in_box(img, b, |mut sub| {
                for o in ops {
                    sub = apply(sub, o)?;
                }
                Ok(sub)
            })?
        }
        Op::Fill { color: c } => {
            let k = color(c)?;
            RgbaImage::from_pixel(w, h, Rgba([k[0], k[1], k[2], 255]))
        }
        Op::Inpaint { x, y, w: bw, h: bh } => {
            let b = ops2::boxpx(&img, *x, *y, *bw, *bh)?;
            ops2::inpaint(img, b)?
        }
        Op::Perspective { corners } => ops2::perspective(&img, corners)?,
        Op::Seamless => ops2::seamless(img),
        Op::CvdSheet => ops2::cvd_sheet(img, |s| {
            [Cvd::Protanopia, Cvd::Deuteranopia, Cvd::Tritanopia].map(|k| color_blind(s.clone(), k))
        })?,
        Op::Stamp {
            png,
            anchor,
            width,
            margin,
            opacity,
            tile,
        } => stamp::stamp(
            img,
            &stamp::StampOpts {
                png,
                anchor,
                width: *width,
                margin: *margin,
                opacity: *opacity,
                tile: *tile,
            },
        )?,
        Op::Pad {
            top,
            right,
            bottom,
            left,
            color: c,
        } => {
            let [r, g, b] = color(c)?;
            let f = |v: f32| (v.clamp(0.0, 2.0) * w as f32).round() as u32;
            let (t, rt, bt, l) = (f(*top), f(*right), f(*bottom), f(*left));
            let mut out = RgbaImage::from_pixel(w + l + rt, h + t + bt, Rgba([r, g, b, 255]));
            imageops::overlay(&mut out, &img, l as i64, t as i64);
            out
        }
        Op::Frame {
            kind,
            dark,
            bg,
            pad,
            shadow,
            label,
            ratio,
        } => frame::frame(
            img,
            &frame::FrameOpts {
                kind,
                dark: *dark,
                bg,
                pad: *pad,
                shadow: *shadow,
                label,
                ratio: *ratio,
            },
        )?,
        Op::DateStamp {
            date,
            color: c,
            size,
            anchor,
            ..
        } => {
            if date.trim().is_empty() {
                return Err(user(
                    "This photo has no date in it (no EXIF). Type the date to print instead.",
                ));
            }
            stamp::date_stamp(img, date, *size, color(c)?, anchor)
        }
    })
}

fn dist(p: &Rgba<u8>, k: [u8; 3]) -> f32 {
    let d: f32 = (0..3).map(|c| (p[c] as f32 - k[c] as f32).powi(2)).sum();
    d.sqrt() / 441.673
}

fn matrix(img: RgbaImage, m: [[f32; 3]; 3]) -> RgbaImage {
    map_rgb(img, |p| {
        let v = [p[0] as f32, p[1] as f32, p[2] as f32];
        for (c, row) in m.iter().enumerate() {
            p[c] = clamp8(row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
        }
    })
}

/// Anti-aliased transparent corners of radius r (pixels).
fn round_corners(mut img: RgbaImage, r: f32) -> RgbaImage {
    let (w, h) = (img.width() as f32, img.height() as f32);
    let r = r.min(w / 2.0).min(h / 2.0);
    if r < 0.5 {
        return img;
    }
    for (x, y, p) in img.enumerate_pixels_mut() {
        let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
        let cx = fx.clamp(r, w - r);
        let cy = fy.clamp(r, h - r);
        let d = ((fx - cx).powi(2) + (fy - cy).powi(2)).sqrt();
        let cover = (r - d + 0.5).clamp(0.0, 1.0);
        if cover < 1.0 {
            p[3] = clamp8(p[3] as f32 * cover);
        }
    }
    img
}

/// Any angle, bilinear, on a canvas that grows to hold the whole photo; the new corners are transparent.
fn rotate_any(img: &RgbaImage, deg: f32) -> RgbaImage {
    let (w, h) = (img.width() as f32, img.height() as f32);
    let (s, c) = deg.to_radians().sin_cos();
    let nw = (w * c.abs() + h * s.abs()).ceil().max(1.0);
    let nh = (w * s.abs() + h * c.abs()).ceil().max(1.0);
    let (cx, cy, ncx, ncy) = (w / 2.0, h / 2.0, nw / 2.0, nh / 2.0);
    let get = |x: i64, y: i64| -> [f32; 4] {
        if x < 0 || y < 0 || x >= w as i64 || y >= h as i64 {
            [0.0; 4]
        } else {
            let p = img.get_pixel(x as u32, y as u32);
            let a = p[3] as f32;
            [p[0] as f32 * a, p[1] as f32 * a, p[2] as f32 * a, a]
        }
    };
    RgbaImage::from_fn(nw as u32, nh as u32, |x, y| {
        // Inverse map the pixel centre into the source (premultiplied, so edges don't fringe dark).
        let (dx, dy) = (x as f32 + 0.5 - ncx, y as f32 + 0.5 - ncy);
        let sx = c * dx + s * dy + cx - 0.5;
        let sy = -s * dx + c * dy + cy - 0.5;
        let (x0, y0) = (sx.floor(), sy.floor());
        let (fx, fy) = (sx - x0, sy - y0);
        let (x0, y0) = (x0 as i64, y0 as i64);
        let q = [
            get(x0, y0),
            get(x0 + 1, y0),
            get(x0, y0 + 1),
            get(x0 + 1, y0 + 1),
        ];
        let mut o = [0f32; 4];
        for (i, v) in o.iter_mut().enumerate() {
            *v = q[0][i] * (1.0 - fx) * (1.0 - fy)
                + q[1][i] * fx * (1.0 - fy)
                + q[2][i] * (1.0 - fx) * fy
                + q[3][i] * fx * fy;
        }
        let a = o[3];
        if a < 0.5 {
            Rgba([0, 0, 0, 0])
        } else {
            Rgba([
                clamp8(o[0] / a),
                clamp8(o[1] / a),
                clamp8(o[2] / a),
                clamp8(a),
            ])
        }
    })
}

fn sobel(img: &RgbaImage) -> RgbaImage {
    let (w, h) = img.dimensions();
    let g: Vec<f32> = img.pixels().map(luma).collect();
    let at = |x: i64, y: i64| {
        g[(y.clamp(0, h as i64 - 1) as u32 * w + x.clamp(0, w as i64 - 1) as u32) as usize]
    };
    RgbaImage::from_fn(w, h, |x, y| {
        let (x, y) = (x as i64, y as i64);
        let gx = at(x + 1, y - 1) + 2.0 * at(x + 1, y) + at(x + 1, y + 1)
            - at(x - 1, y - 1)
            - 2.0 * at(x - 1, y)
            - at(x - 1, y + 1);
        let gy = at(x - 1, y + 1) + 2.0 * at(x, y + 1) + at(x + 1, y + 1)
            - at(x - 1, y - 1)
            - 2.0 * at(x, y - 1)
            - at(x + 1, y - 1);
        let v = clamp8((gx * gx + gy * gy).sqrt() / 2.5);
        Rgba([v, v, v, img.get_pixel(x as u32, y as u32)[3]])
    })
}

fn pixelate(mut img: RgbaImage, block: u32) -> RgbaImage {
    let (w, h) = img.dimensions();
    for by in (0..h).step_by(block as usize) {
        for bx in (0..w).step_by(block as usize) {
            let (ex, ey) = ((bx + block).min(w), (by + block).min(h));
            let mut sum = [0u64; 4];
            for y in by..ey {
                for x in bx..ex {
                    let p = img.get_pixel(x, y);
                    (0..4).for_each(|c| sum[c] += p[c] as u64);
                }
            }
            let n = ((ex - bx) * (ey - by)) as u64;
            let avg = Rgba([
                (sum[0] / n) as u8,
                (sum[1] / n) as u8,
                (sum[2] / n) as u8,
                (sum[3] / n) as u8,
            ]);
            for y in by..ey {
                for x in bx..ex {
                    img.put_pixel(x, y, avg);
                }
            }
        }
    }
    img
}

/// Black dots on white, one per cell, sized by how dark the cell is.
fn halftone(img: &RgbaImage, cell: u32) -> RgbaImage {
    let (w, h) = img.dimensions();
    let mut out = RgbaImage::from_pixel(w, h, Rgba([255, 255, 255, 255]));
    for by in (0..h).step_by(cell as usize) {
        for bx in (0..w).step_by(cell as usize) {
            let (ex, ey) = ((bx + cell).min(w), (by + cell).min(h));
            let mut sum = 0f32;
            for y in by..ey {
                for x in bx..ex {
                    sum += luma(img.get_pixel(x, y));
                }
            }
            let dark = 1.0 - sum / ((ex - bx) * (ey - by)) as f32 / 255.0;
            let r = dark.sqrt() * cell as f32 * std::f32::consts::FRAC_1_SQRT_2;
            let (cx, cy) = (bx as f32 + cell as f32 / 2.0, by as f32 + cell as f32 / 2.0);
            for y in by..ey {
                for x in bx..ex {
                    let d = ((x as f32 + 0.5 - cx).powi(2) + (y as f32 + 0.5 - cy).powi(2)).sqrt();
                    let v = clamp8(255.0 * (1.0 - (r - d + 0.5).clamp(0.0, 1.0)));
                    out.put_pixel(x, y, Rgba([v, v, v, img.get_pixel(x, y)[3]]));
                }
            }
        }
    }
    out
}

/// Machado, Oliveira & Fernandes (2009) at full severity, applied in linear light.
fn color_blind(img: RgbaImage, kind: Cvd) -> RgbaImage {
    let m = match kind {
        Cvd::Protanopia => [
            [0.152286, 1.052583, -0.204868],
            [0.114503, 0.786281, 0.099216],
            [-0.003882, -0.048116, 1.051998],
        ],
        Cvd::Deuteranopia => [
            [0.367322, 0.860646, -0.227968],
            [0.280085, 0.672501, 0.047413],
            [-0.011820, 0.042940, 0.968881],
        ],
        Cvd::Tritanopia => [
            [1.255528, -0.076749, -0.178779],
            [-0.078411, 0.930809, 0.147602],
            [0.004733, 0.691367, 0.303900],
        ],
        Cvd::Achromatopsia => [[0.2126, 0.7152, 0.0722]; 3],
    };
    let to_lin: Vec<f32> = (0..256)
        .map(|i| {
            let v = i as f32 / 255.0;
            if v <= 0.04045 {
                v / 12.92
            } else {
                ((v + 0.055) / 1.055).powf(2.4)
            }
        })
        .collect();
    let to_srgb = |v: f32| {
        let v = v.clamp(0.0, 1.0);
        clamp8(
            255.0
                * if v <= 0.003_130_8 {
                    v * 12.92
                } else {
                    1.055 * v.powf(1.0 / 2.4) - 0.055
                },
        )
    };
    map_rgb(img, |p| {
        let v = [
            to_lin[p[0] as usize],
            to_lin[p[1] as usize],
            to_lin[p[2] as usize],
        ];
        for (c, row) in m.iter().enumerate() {
            p[c] = to_srgb(row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
        }
    })
}

/// Stretches each channel so its darkest 0.5% reaches black and its brightest 0.5% white.
fn auto_levels(img: RgbaImage) -> RgbaImage {
    let mut hist = [[0u64; 256]; 3];
    for p in img.pixels() {
        (0..3).for_each(|c| hist[c][p[c] as usize] += 1);
    }
    let n = (img.width() as u64 * img.height() as u64).max(1);
    let cut = n / 200;
    let tables: Vec<[u8; 256]> = hist
        .iter()
        .map(|hc| {
            let (mut lo, mut acc) = (0usize, 0u64);
            while lo < 255 && acc + hc[lo] <= cut {
                acc += hc[lo];
                lo += 1;
            }
            let (mut hi, mut acc) = (255usize, 0u64);
            while hi > 0 && acc + hc[hi] <= cut {
                acc += hc[hi];
                hi -= 1;
            }
            if hi <= lo + 8 {
                return lut(|v| v);
            }
            let (lo, hi) = (lo as f32, hi as f32);
            lut(|v| (v - lo) * 255.0 / (hi - lo))
        })
        .collect();
    map_rgb(img, |p| {
        (0..3).for_each(|c| p[c] = tables[c][p[c] as usize])
    })
}

/// Median of each (2r+1)² neighbourhood: removes speckle and keeps edges.
fn median(img: &RgbaImage, r: i32) -> RgbaImage {
    let (w, h) = img.dimensions();
    let mut buf = Vec::with_capacity(((2 * r + 1) * (2 * r + 1)) as usize);
    let mut out = img.clone();
    for y in 0..h as i32 {
        for x in 0..w as i32 {
            let mut px = [0u8; 4];
            for (c, v) in px.iter_mut().enumerate().take(3) {
                buf.clear();
                for dy in -r..=r {
                    for dx in -r..=r {
                        let (sx, sy) = (
                            (x + dx).clamp(0, w as i32 - 1),
                            (y + dy).clamp(0, h as i32 - 1),
                        );
                        buf.push(img.get_pixel(sx as u32, sy as u32)[c]);
                    }
                }
                let mid = buf.len() / 2;
                *v = *buf.select_nth_unstable(mid).1;
            }
            px[3] = img.get_pixel(x as u32, y as u32)[3];
            out.put_pixel(x as u32, y as u32, Rgba(px));
        }
    }
    out
}

/// A 3D colour lookup table from an Adobe/Resolve .cube file, read with trilinear interpolation.
struct Cube {
    n: usize,
    min: [f32; 3],
    max: [f32; 3],
    data: Vec<[f32; 3]>,
}

impl Cube {
    fn parse(text: &str) -> Result<Cube, Error> {
        let bad = |m: &str| Error::User(format!("This .cube file can't be used: {m}."));
        let (mut n, mut min, mut max, mut data) = (0usize, [0f32; 3], [1f32; 3], Vec::new());
        for line in text.lines() {
            let t = line.trim();
            if t.is_empty() || t.starts_with('#') || t.starts_with("TITLE") {
                continue;
            }
            let mut parts = t.split_whitespace();
            let first = parts.next().unwrap_or("");
            let nums = |p: std::str::SplitWhitespace| -> Result<[f32; 3], Error> {
                let v: Vec<f32> = p
                    .map(|x| x.parse::<f32>())
                    .collect::<Result<_, _>>()
                    .map_err(|_| bad("a number is unreadable"))?;
                v.try_into()
                    .map_err(|_| bad("a line doesn't have three numbers"))
            };
            match first {
                "LUT_3D_SIZE" => {
                    n = parts
                        .next()
                        .and_then(|v| v.parse().ok())
                        .filter(|v| (2..=128).contains(v))
                        .ok_or_else(|| bad("the size must be 2 to 128"))?
                }
                "LUT_1D_SIZE" => return Err(bad("it is a 1D LUT; only 3D LUTs are supported")),
                "DOMAIN_MIN" => min = nums(parts)?,
                "DOMAIN_MAX" => max = nums(parts)?,
                _ if first.parse::<f32>().is_ok() => {
                    let rest = nums(t.split_whitespace())?;
                    data.push(rest);
                }
                _ => {}
            }
        }
        if n == 0 {
            return Err(bad("there is no LUT_3D_SIZE line"));
        }
        if data.len() != n * n * n {
            return Err(bad(&format!(
                "it should have {} colour lines, not {}",
                n * n * n,
                data.len()
            )));
        }
        if (0..3).any(|c| max[c] <= min[c]) {
            return Err(bad("its domain is empty"));
        }
        Ok(Cube { n, min, max, data })
    }

    fn at(&self, r: u8, g: u8, b: u8) -> [f32; 3] {
        let n = self.n;
        let pos = |v: u8, c: usize| {
            ((v as f32 / 255.0 - self.min[c]) / (self.max[c] - self.min[c])).clamp(0.0, 1.0)
                * (n - 1) as f32
        };
        let (fr, fg, fb) = (pos(r, 0), pos(g, 1), pos(b, 2));
        let (r0, g0, b0) = (
            fr.floor() as usize,
            fg.floor() as usize,
            fb.floor() as usize,
        );
        let (r1, g1, b1) = (
            (r0 + 1).min(n - 1),
            (g0 + 1).min(n - 1),
            (b0 + 1).min(n - 1),
        );
        let (dr, dg, db) = (fr - r0 as f32, fg - g0 as f32, fb - b0 as f32);
        // Red changes fastest in the file.
        let v = |r: usize, g: usize, b: usize| self.data[r + g * n + b * n * n];
        let mut o = [0f32; 3];
        for (c, out) in o.iter_mut().enumerate() {
            let c00 = v(r0, g0, b0)[c] * (1.0 - dr) + v(r1, g0, b0)[c] * dr;
            let c10 = v(r0, g1, b0)[c] * (1.0 - dr) + v(r1, g1, b0)[c] * dr;
            let c01 = v(r0, g0, b1)[c] * (1.0 - dr) + v(r1, g0, b1)[c] * dr;
            let c11 = v(r0, g1, b1)[c] * (1.0 - dr) + v(r1, g1, b1)[c] * dr;
            *out = (c00 * (1.0 - dg) + c10 * dg) * (1.0 - db) + (c01 * (1.0 - dg) + c11 * dg) * db;
        }
        o
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgb, RgbImage};
    use std::io::Cursor;

    fn png(w: u32, h: u32) -> Vec<u8> {
        let img = RgbImage::from_fn(w, h, |x, y| {
            Rgb([
                (x * 255 / w) as u8,
                (y * 255 / h) as u8,
                ((x ^ y) % 255) as u8,
            ])
        });
        let mut out = Cursor::new(Vec::new());
        img.write_to(&mut out, ImageFormat::Png).unwrap();
        out.into_inner()
    }
    fn pipe(ops: Vec<Op>, format: OutFormat) -> Pipeline {
        Pipeline {
            ops,
            format,
            quality: 80,
            bg: String::new(),
            dpi: 0,
            target_kb: 0,
        }
    }
    fn back(o: &Output) -> RgbaImage {
        image::load_from_memory(&o.bytes).unwrap().to_rgba8()
    }

    #[test]
    fn every_op_runs_and_re_decodes() {
        let src = png(120, 80);
        let cube = "LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n";
        let all = vec![
            Op::Resize {
                width: 60,
                height: 0,
                fit: Fit::Fit,
                percent: 0.0,
                enlarge: false,
            },
            Op::Crop {
                x: 0.1,
                y: 0.1,
                w: 0.5,
                h: 0.5,
            },
            Op::Ratio {
                w: 1.0,
                h: 1.0,
                focus: Focus::Top,
            },
            Op::Rotate { deg: 30.0 },
            Op::Flip { h: true, v: true },
            Op::Border {
                size: 5.0,
                color: "#ff0000".into(),
            },
            Op::Round { radius: 10.0 },
            Op::Circle,
            Op::Gray,
            Op::Sepia { amount: 1.0 },
            Op::Invert,
            Op::Adjust {
                brightness: 0.2,
                contrast: 0.3,
                saturation: -0.5,
            },
            Op::Hue { deg: 90.0 },
            Op::Gamma { gamma: 2.2 },
            Op::Posterize { levels: 4 },
            Op::Threshold { level: 128 },
            Op::Solarize { level: 128 },
            Op::Duotone {
                dark: "#000033".into(),
                light: "#ffcc00".into(),
            },
            Op::Colorize {
                color: "#3366ff".into(),
                amount: 0.7,
            },
            Op::Vignette { amount: 0.8 },
            Op::Grain { amount: 0.5 },
            Op::Blur { radius: 2.0 },
            Op::Sharpen { amount: 1.0 },
            Op::Emboss,
            Op::Edges,
            Op::Sketch,
            Op::Pixelate { size: 10.0 },
            Op::Halftone { size: 5.0 },
            Op::ColorBlind {
                kind: Cvd::Deuteranopia,
            },
            Op::Replace {
                from: "#ff0000".into(),
                to: "#0000ff".into(),
                tolerance: 0.3,
            },
            Op::KeyOut {
                color: "#00ff00".into(),
                tolerance: 0.2,
                soft: 0.1,
                despill: true,
            },
            Op::Ink {
                level: 160,
                color: "#000080".into(),
            },
            Op::AutoLevels,
            Op::Denoise { strength: 1 },
            Op::Lut {
                cube: cube.into(),
                amount: 1.0,
            },
            Op::Palette { colors: 8 },
            Op::Region {
                x: 0.1,
                y: 0.1,
                w: 0.3,
                h: 0.3,
                ops: vec![
                    Op::Pixelate { size: 10.0 },
                    Op::Fill {
                        color: "#000000".into(),
                    },
                ],
            },
            Op::Inpaint {
                x: 0.4,
                y: 0.4,
                w: 0.2,
                h: 0.1,
            },
            Op::Perspective {
                corners: [[0.1, 0.05], [0.9, 0.0], [1.0, 1.0], [0.0, 0.9]],
            },
            Op::Seamless,
            Op::CvdSheet,
            Op::Pad {
                top: 0.0,
                right: 0.05,
                bottom: 0.2,
                left: 0.05,
                color: "#ffffff".into(),
            },
            Op::Frame {
                kind: "phone".into(),
                dark: true,
                bg: "#f7f2e8".into(),
                pad: 6.0,
                shadow: true,
                label: String::new(),
                ratio: 0.0,
            },
            Op::DateStamp {
                date: "'26 12 13".into(),
                order: String::new(),
                color: orange(),
                size: 0.05,
                anchor: br(),
            },
        ];
        for op in all {
            let name = format!("{op:?}");
            let o = run(&src, &pipe(vec![op], OutFormat::Png))
                .unwrap_or_else(|e| panic!("{name}: {e}"));
            let img = back(&o);
            assert_eq!((img.width(), img.height()), (o.width, o.height), "{name}");
        }
    }

    #[test]
    fn geometry_is_exact() {
        let src = png(400, 300);
        let o = run(
            &src,
            &pipe(
                vec![Op::Resize {
                    width: 200,
                    height: 0,
                    fit: Fit::Fit,
                    percent: 0.0,
                    enlarge: false,
                }],
                OutFormat::Png,
            ),
        )
        .unwrap();
        assert_eq!((o.width, o.height), (200, 150));
        let o = run(
            &src,
            &pipe(
                vec![Op::Resize {
                    width: 100,
                    height: 100,
                    fit: Fit::Cover,
                    percent: 0.0,
                    enlarge: false,
                }],
                OutFormat::Jpg,
            ),
        )
        .unwrap();
        assert_eq!((o.width, o.height), (100, 100));
        let o = run(
            &src,
            &pipe(
                vec![Op::Ratio {
                    w: 16.0,
                    h: 9.0,
                    focus: Focus::Center,
                }],
                OutFormat::Png,
            ),
        )
        .unwrap();
        assert_eq!((o.width, o.height), (400, 225));
        let o = run(&src, &pipe(vec![Op::Rotate { deg: 90.0 }], OutFormat::Png)).unwrap();
        assert_eq!((o.width, o.height), (300, 400));
        let o = run(
            &src,
            &pipe(
                vec![Op::Border {
                    size: 10.0,
                    color: "#000000".into(),
                }],
                OutFormat::Png,
            ),
        )
        .unwrap();
        assert_eq!((o.width, o.height), (460, 360));
        // Lossless rotate there and back is pixel-identical.
        let there = run(
            &src,
            &pipe(
                vec![Op::Rotate { deg: 90.0 }, Op::Rotate { deg: -90.0 }],
                OutFormat::Png,
            ),
        )
        .unwrap();
        assert_eq!(
            back(&there).as_raw(),
            image::load_from_memory(&src).unwrap().to_rgba8().as_raw()
        );
    }

    #[test]
    fn circle_and_corners_are_transparent() {
        let o = run(&png(100, 80), &pipe(vec![Op::Circle], OutFormat::Png)).unwrap();
        let img = back(&o);
        assert_eq!((img.width(), img.height()), (80, 80));
        assert_eq!(img.get_pixel(0, 0)[3], 0);
        assert_eq!(img.get_pixel(40, 40)[3], 255);
    }

    #[test]
    fn formats_have_the_right_magic() {
        let src = png(64, 48);
        for (f, magic) in [
            (OutFormat::Jpg, &b"\xFF\xD8\xFF"[..]),
            (OutFormat::Png, b"\x89PNG"),
            (OutFormat::Webp, b"RIFF"),
            (OutFormat::Bmp, b"BM"),
            (OutFormat::Gif, b"GIF8"),
            (OutFormat::Ico, b"\0\0\x01\0"),
            (OutFormat::Tiff, b"II*\0"),
        ] {
            let o = run(&src, &pipe(vec![], f)).unwrap();
            assert!(o.bytes.starts_with(magic), "{f:?}");
            assert_eq!(back(&o).dimensions(), (64, 48), "{f:?}");
        }
        // Same keeps the input format.
        assert_eq!(
            run(&src, &pipe(vec![], OutFormat::Same)).unwrap().format,
            Format::Png
        );
    }

    #[test]
    fn size_target_is_met() {
        let src = png(1200, 900);
        let mut p = pipe(vec![], OutFormat::Jpg);
        p.target_kb = 20;
        let o = run(&src, &p).unwrap();
        assert!(
            o.met && o.bytes.len() <= 20 * 1024,
            "{} bytes",
            o.bytes.len()
        );
    }

    #[test]
    fn dpi_is_written() {
        let src = png(64, 48);
        let mut p = pipe(vec![], OutFormat::Jpg);
        p.dpi = 300;
        let j = run(&src, &p).unwrap().bytes;
        assert_eq!((j[13], u16::from_be_bytes([j[14], j[15]])), (1, 300));
        p.format = OutFormat::Png;
        let b = run(&src, &p).unwrap().bytes;
        let i = b.windows(4).position(|w| w == b"pHYs").unwrap();
        assert_eq!(
            u32::from_be_bytes([b[i + 4], b[i + 5], b[i + 6], b[i + 7]]),
            11811
        );
        assert!(image::load_from_memory(&b).is_ok());
    }

    #[test]
    fn key_out_makes_the_colour_transparent() {
        let img = RgbImage::from_fn(10, 10, |x, _| {
            if x < 5 {
                Rgb([0, 255, 0])
            } else {
                Rgb([200, 30, 30])
            }
        });
        let mut c = Cursor::new(Vec::new());
        img.write_to(&mut c, ImageFormat::Png).unwrap();
        let o = run(
            &c.into_inner(),
            &pipe(
                vec![Op::KeyOut {
                    color: "#00ff00".into(),
                    tolerance: 0.2,
                    soft: 0.05,
                    despill: true,
                }],
                OutFormat::Png,
            ),
        )
        .unwrap();
        let px = back(&o);
        assert_eq!(px.get_pixel(1, 1)[3], 0);
        assert_eq!(px.get_pixel(8, 1)[3], 255);
    }

    #[test]
    fn identity_lut_changes_nothing_much() {
        let cube = "LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n";
        let l = Cube::parse(cube).unwrap();
        let o = l.at(40, 128, 220);
        assert!((o[0] * 255.0 - 40.0).abs() < 1.0 && (o[2] * 255.0 - 220.0).abs() < 1.0);
        assert!(matches!(Cube::parse("LUT_1D_SIZE 4"), Err(Error::User(_))));
    }

    #[test]
    fn bad_input_is_a_user_error() {
        assert!(matches!(
            run(b"junk", &pipe(vec![], OutFormat::Png)),
            Err(Error::User(_))
        ));
        assert!(matches!(
            run(
                &png(10, 10),
                &pipe(
                    vec![Op::Border {
                        size: 1.0,
                        color: "red".into()
                    }],
                    OutFormat::Png
                )
            ),
            Err(Error::User(_))
        ));
        assert!(matches!(
            run(
                &png(10, 10),
                &pipe(
                    vec![Op::Crop {
                        x: 0.5,
                        y: 0.5,
                        w: 0.0,
                        h: 0.0
                    }],
                    OutFormat::Png
                )
            ),
            Err(Error::User(_))
        ));
        assert!(matches!(
            run(
                &png(10, 10),
                &pipe(vec![Op::Blur { radius: f32::NAN }], OutFormat::Png)
            ),
            Err(Error::User(_))
        ));
    }
}
