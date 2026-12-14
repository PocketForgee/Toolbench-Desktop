//! Photo compression: decode (EXIF orientation applied), resize, encode as JPEG (mozjpeg), WebP (libwebp)
//! or PNG (oxipng). Re-encoding writes no metadata, so location and camera details never reach the output.

use std::io::Cursor;

use fast_image_resize::{
    FilterType, PixelType, ResizeAlg, ResizeOptions, Resizer, images::Image as FirImage,
};
use image::{DynamicImage, ImageDecoder, ImageReader, Limits, RgbImage, RgbaImage};
use serde::{Deserialize, Serialize};

use crate::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Jpg,
    Webp,
    Png,
    Bmp,
    Gif,
    Ico,
    Tiff,
    Avif,
}

impl Format {
    pub fn ext(self) -> &'static str {
        match self {
            Format::Jpg => "jpg",
            Format::Webp => "webp",
            Format::Png => "png",
            Format::Bmp => "bmp",
            Format::Gif => "gif",
            Format::Ico => "ico",
            Format::Tiff => "tiff",
            Format::Avif => "avif",
        }
    }
    pub fn mime(self) -> &'static str {
        match self {
            Format::Jpg => "image/jpeg",
            Format::Webp => "image/webp",
            Format::Png => "image/png",
            Format::Bmp => "image/bmp",
            Format::Gif => "image/gif",
            Format::Ico => "image/x-icon",
            Format::Tiff => "image/tiff",
            Format::Avif => "image/avif",
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressOpts {
    /// 1–100; PNG is lossless and ignores it.
    pub quality: u8,
    pub format: Format,
    /// Longest side in pixels; 0 keeps the size. Never enlarges.
    pub max_side: u32,
}

/// Largest side accepted. JPEG itself stops at 65,535; 16,384 keeps one decode under ~1 GB.
const MAX_SIDE: u32 = 16_384;
const MAX_ALLOC: u64 = 1 << 30;

/// Decodes any supported photo with its EXIF orientation applied.
pub fn decode(bytes: &[u8]) -> Result<DynamicImage, Error> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| Error::User("This file can't be read.".into()))?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(MAX_ALLOC);
    reader.limits(limits);
    if reader.format().is_none() {
        return Err(Error::User(
            "This isn't a picture Tool Kit can open. Try JPG, PNG, WebP, GIF, BMP, TIFF or ICO."
                .into(),
        ));
    }
    let mut decoder = reader.into_decoder().map_err(decode_err)?;
    let orientation = decoder
        .orientation()
        .unwrap_or(image::metadata::Orientation::NoTransforms);
    let mut img = DynamicImage::from_decoder(decoder).map_err(decode_err)?;
    img.apply_orientation(orientation);
    Ok(img)
}

fn decode_err(e: image::ImageError) -> Error {
    match e {
        image::ImageError::Limits(_) => Error::User(
            "This photo is too large. The longest side must be 16,384 pixels or less.".into(),
        ),
        image::ImageError::Unsupported(_) => {
            Error::User("This photo's format isn't supported. Try JPG, PNG or WebP.".into())
        }
        _ => Error::User("This photo is damaged or not a photo.".into()),
    }
}

/// Size after fitting the longest side into `max_side` (0 = unchanged). Never enlarges, never 0.
pub fn fit(w: u32, h: u32, max_side: u32) -> (u32, u32) {
    let long = w.max(h);
    if max_side == 0 || long <= max_side {
        return (w, h);
    }
    let s = max_side as f64 / long as f64;
    (
        ((w as f64 * s).round() as u32).max(1),
        ((h as f64 * s).round() as u32).max(1),
    )
}

/// Pixels ready for an encoder: RGB when the output has no alpha (JPEG, or an opaque photo), else RGBA.
enum Pixels {
    Rgb(RgbImage),
    Rgba(RgbaImage),
}

fn prepare(img: &DynamicImage, format: Format, w: u32, h: u32) -> Result<Pixels, Error> {
    let alpha = img.color().has_alpha() && format != Format::Jpg;
    let (src, pt) = if alpha {
        (img.to_rgba8().into_raw(), PixelType::U8x4)
    } else if img.color().has_alpha() {
        (flatten_on_white(img.to_rgba8()).into_raw(), PixelType::U8x3)
    } else {
        (img.to_rgb8().into_raw(), PixelType::U8x3)
    };
    let data = if (w, h) == (img.width(), img.height()) {
        src
    } else {
        let src = FirImage::from_vec_u8(img.width(), img.height(), src, pt)
            .map_err(|e| Error::Engine(e.to_string()))?;
        let mut dst = FirImage::new(w, h, pt);
        Resizer::new()
            .resize(
                &src,
                &mut dst,
                &ResizeOptions::new().resize_alg(ResizeAlg::Convolution(FilterType::Lanczos3)),
            )
            .map_err(|e| Error::Engine(e.to_string()))?;
        dst.into_vec()
    };
    let bad = || Error::Engine("resize produced the wrong size".into());
    Ok(if alpha {
        Pixels::Rgba(RgbaImage::from_raw(w, h, data).ok_or_else(bad)?)
    } else {
        Pixels::Rgb(RgbImage::from_raw(w, h, data).ok_or_else(bad)?)
    })
}

/// JPEG has no transparency: transparent parts become white, as they look on a page.
fn flatten_on_white(rgba: RgbaImage) -> RgbImage {
    let (w, h) = rgba.dimensions();
    let mut out = Vec::with_capacity((w * h * 3) as usize);
    for p in rgba.pixels() {
        let a = p[3] as u32;
        for c in 0..3 {
            out.push(((p[c] as u32 * a + 255 * (255 - a) + 127) / 255) as u8);
        }
    }
    RgbImage::from_raw(w, h, out).expect("buffer sized from dimensions")
}

fn encode(px: &Pixels, format: Format, quality: u8, png_level: u8) -> Result<Vec<u8>, Error> {
    match px {
        Pixels::Rgb(img) => encode_raw(
            img.as_raw(),
            img.width(),
            img.height(),
            false,
            format,
            quality,
            png_level,
        ),
        Pixels::Rgba(img) => encode_raw(
            img.as_raw(),
            img.width(),
            img.height(),
            true,
            format,
            quality,
            png_level,
        ),
    }
}

/// Raw RGB or RGBA bytes to a file. JPEG and BMP need RGB.
fn encode_raw(
    data: &[u8],
    w: u32,
    h: u32,
    alpha: bool,
    format: Format,
    quality: u8,
    png_level: u8,
) -> Result<Vec<u8>, Error> {
    let q = quality.clamp(1, 100);
    let ec = if alpha {
        image::ExtendedColorType::Rgba8
    } else {
        image::ExtendedColorType::Rgb8
    };
    match format {
        Format::Jpg => {
            assert!(!alpha, "JPEG pixels are always RGB");
            encode_jpeg(
                &RgbImage::from_raw(w, h, data.to_vec())
                    .ok_or_else(|| Error::Engine("bad JPEG buffer".into()))?,
                q,
            )
        }
        // WebP stops at 16,383 px a side; the encoder would panic (and abort the app) past it.
        Format::Webp if w > 16_383 || h > 16_383 => Err(Error::User(
            "WebP pictures can be at most 16,383 pixels on a side. Shrink it, or save as PNG or JPG.".into(),
        )),
        Format::Webp => {
            let enc = if alpha {
                webp::Encoder::from_rgba(data, w, h)
            } else {
                webp::Encoder::from_rgb(data, w, h)
            };
            enc.encode_simple(false, q as f32)
                .map(|m| m.to_vec())
                .map_err(|e| Error::Engine(format!("WebP encode: {e:?}")))
        }
        Format::Png => {
            let color = if alpha {
                oxipng::ColorType::RGBA
            } else {
                oxipng::ColorType::RGB {
                    transparent_color: None,
                }
            };
            let raw = oxipng::RawImage::new(w, h, color, oxipng::BitDepth::Eight, data.to_vec())
                .map_err(|e| Error::Engine(e.to_string()))?;
            raw.create_optimized_png(&oxipng::Options::from_preset(png_level))
                .map_err(|e| Error::Engine(e.to_string()))
        }
        Format::Avif => {
            // rav1e at speed 7: a 12 MP photo in a few seconds on a phone, close to speed 4's size.
            let enc = ravif::Encoder::new()
                .with_quality(q as f32)
                .with_alpha_quality(q as f32)
                .with_speed(7);
            let (w, h) = (w as usize, h as usize);
            let r = if alpha {
                let px: Vec<ravif::RGBA8> = data.as_chunks::<4>().0.iter().map(|c| ravif::RGBA8::new(c[0], c[1], c[2], c[3])).collect();
                enc.encode_rgba(ravif::Img::new(&px[..], w, h))
            } else {
                let px: Vec<ravif::RGB8> = data.as_chunks::<3>().0.iter().map(|c| ravif::RGB8::new(c[0], c[1], c[2])).collect();
                enc.encode_rgb(ravif::Img::new(&px[..], w, h))
            };
            r.map(|e| e.avif_file).map_err(|e| Error::Engine(format!("AVIF encode: {e}")))
        }
        Format::Bmp | Format::Gif | Format::Ico | Format::Tiff => {
            let f = match format {
                Format::Bmp => image::ImageFormat::Bmp,
                Format::Gif => image::ImageFormat::Gif,
                Format::Ico => image::ImageFormat::Ico,
                _ => image::ImageFormat::Tiff,
            };
            let mut out = Cursor::new(Vec::new());
            image::write_buffer_with_format(&mut out, data, w, h, ec, f)
                .map_err(|e| Error::Engine(e.to_string()))?;
            Ok(out.into_inner())
        }
    }
}

/// An edited RGBA picture to a file: flattened onto `bg` when the format has no transparency or none is used.
pub(crate) fn encode_rgba(
    img: &RgbaImage,
    format: Format,
    quality: u8,
    bg: &str,
) -> Result<Vec<u8>, Error> {
    let opaque = img.pixels().all(|p| p[3] == 255);
    let alpha_ok = matches!(
        format,
        Format::Png | Format::Webp | Format::Gif | Format::Ico | Format::Tiff | Format::Avif
    );
    if alpha_ok && (!opaque || matches!(format, Format::Gif | Format::Ico)) {
        return encode_raw(
            img.as_raw(),
            img.width(),
            img.height(),
            true,
            format,
            quality,
            2,
        );
    }
    let [r, g, b] = hex_rgb(bg);
    let mut rgb = Vec::with_capacity((img.width() * img.height() * 3) as usize);
    for p in img.pixels() {
        let a = p[3] as u32;
        for (c, bgc) in [r, g, b].into_iter().enumerate() {
            rgb.push(((p[c] as u32 * a + bgc as u32 * (255 - a) + 127) / 255) as u8);
        }
    }
    encode_raw(&rgb, img.width(), img.height(), false, format, quality, 2)
}

/// Lanczos3 resize of an RGBA picture, optionally of a crop box (source pixels).
pub(crate) fn resize_lanczos(
    src: &RgbaImage,
    crop: Option<(f64, f64, f64, f64)>,
    w: u32,
    h: u32,
) -> Result<RgbaImage, Error> {
    resize_rgba(
        src,
        crop,
        w,
        h,
        ResizeAlg::Convolution(FilterType::Lanczos3),
    )
}

fn encode_jpeg(img: &RgbImage, q: u8) -> Result<Vec<u8>, Error> {
    // `decode` caps sides at 16,384, well inside libjpeg's 65,500, so libjpeg's error path (a panic) can't trigger.
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 || w > MAX_SIDE || h > MAX_SIDE {
        return Err(Error::Engine("bad JPEG size".into()));
    }
    let mut c = mozjpeg::Compress::new(mozjpeg::ColorSpace::JCS_RGB);
    c.set_size(w as usize, h as usize);
    c.set_quality(q as f32);
    c.set_progressive_mode();
    c.set_optimize_scans(true);
    let mut c = c
        .start_compress(Vec::new())
        .map_err(|e| Error::Engine(e.to_string()))?;
    c.write_scanlines(img.as_raw())
        .map_err(|e| Error::Engine(e.to_string()))?;
    c.finish().map_err(|e| Error::Engine(e.to_string()))
}

/// Compresses one photo.
pub fn compress(bytes: &[u8], o: &CompressOpts) -> Result<Vec<u8>, Error> {
    let img = decode(bytes)?;
    let (w, h) = fit(img.width(), img.height(), o.max_side);
    let px = prepare(&img, o.format, w, h)?;
    encode(&px, o.format, o.quality, 2)
}

/// Estimated output size: encode at a quarter of the target area, then scale by four.
/// Fast enough to run as the settings change; the label in the UI says it is an estimate.
pub fn estimate(bytes: &[u8], o: &CompressOpts) -> Result<u64, Error> {
    let img = decode(bytes)?;
    let (w, h) = fit(img.width(), img.height(), o.max_side);
    let (qw, qh) = ((w / 2).max(1), (h / 2).max(1));
    let px = prepare(&img, o.format, qw, qh)?;
    let n = encode(&px, o.format, o.quality, 1)?.len() as u64;
    Ok(n * (w as u64 * h as u64) / (qw as u64 * qh as u64).max(1))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FitMode {
    /// Fill the frame, cropping what spills over.
    Cover,
    /// The whole photo on a solid background.
    Contain,
    /// The whole photo on a blurred, enlarged copy of itself.
    Blur,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Focus {
    Center,
    Top,
    Bottom,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvasOpts {
    pub width: u32,
    pub height: u32,
    pub mode: FitMode,
    pub focus: Focus,
    /// #rrggbb for Contain, and behind transparency in JPEG.
    pub bg: String,
    pub format: Format,
    pub quality: u8,
}

pub(crate) fn hex_rgb(s: &str) -> [u8; 3] {
    let h = s.trim().trim_start_matches('#');
    let v = u32::from_str_radix(h, 16)
        .ok()
        .filter(|_| h.len() == 6)
        .unwrap_or(0xffffff);
    [(v >> 16) as u8, (v >> 8) as u8, v as u8]
}

/// Resizes `src` (optionally a crop box of it, in source pixels) to w × h with Lanczos3.
fn resize_rgba(
    src: &RgbaImage,
    crop: Option<(f64, f64, f64, f64)>,
    w: u32,
    h: u32,
    alg: ResizeAlg,
) -> Result<RgbaImage, Error> {
    let from = FirImage::from_vec_u8(
        src.width(),
        src.height(),
        src.as_raw().clone(),
        PixelType::U8x4,
    )
    .map_err(|e| Error::Engine(e.to_string()))?;
    let mut dst = FirImage::new(w.max(1), h.max(1), PixelType::U8x4);
    let mut o = ResizeOptions::new().resize_alg(alg);
    if let Some((l, t, cw, ch)) = crop {
        o = o.crop(l, t, cw, ch);
    }
    Resizer::new()
        .resize(&from, &mut dst, &o)
        .map_err(|e| Error::Engine(e.to_string()))?;
    RgbaImage::from_raw(w.max(1), h.max(1), dst.into_vec())
        .ok_or_else(|| Error::Engine("resize produced the wrong size".into()))
}

/// A photo fitted to an exact frame (social posts, banners, thumbnails).
pub fn canvas(bytes: &[u8], o: &CanvasOpts) -> Result<Vec<u8>, Error> {
    let (fw, fh) = (o.width.clamp(1, 8192), o.height.clamp(1, 8192));
    let src = decode(bytes)?.to_rgba8();
    let (w, h) = (src.width() as f64, src.height() as f64);
    let lanczos = ResizeAlg::Convolution(FilterType::Lanczos3);
    // The crop box with the frame's shape, placed by focus.
    let cover_box = || {
        let (cw, ch) = if w / h > fw as f64 / fh as f64 {
            (h * fw as f64 / fh as f64, h)
        } else {
            (w, w * fh as f64 / fw as f64)
        };
        let top = match o.focus {
            Focus::Top => 0.0,
            Focus::Center => (h - ch) / 2.0,
            Focus::Bottom => h - ch,
        };
        ((w - cw) / 2.0, top, cw, ch)
    };
    let out = match o.mode {
        FitMode::Cover => resize_rgba(&src, Some(cover_box()), fw, fh, lanczos)?,
        FitMode::Contain | FitMode::Blur => {
            let mut bg = if o.mode == FitMode::Blur {
                // Shrink hard, then stretch back: a soft blur for a fraction of a real blur's cost.
                let small = resize_rgba(
                    &src,
                    Some(cover_box()),
                    (fw / 24).max(2),
                    (fh / 24).max(2),
                    ResizeAlg::Convolution(FilterType::Box),
                )?;
                let mut b = resize_rgba(
                    &small,
                    None,
                    fw,
                    fh,
                    ResizeAlg::Convolution(FilterType::CatmullRom),
                )?;
                for p in b.pixels_mut() {
                    for c in 0..3 {
                        p[c] = (p[c] as u16 * 4 / 5) as u8;
                    }
                    p[3] = 255;
                }
                b
            } else {
                let [r, g, b] = hex_rgb(&o.bg);
                RgbaImage::from_pixel(fw, fh, image::Rgba([r, g, b, 255]))
            };
            let s = (fw as f64 / w).min(fh as f64 / h);
            let (iw, ih) = (
                ((w * s).round() as u32).clamp(1, fw),
                ((h * s).round() as u32).clamp(1, fh),
            );
            let fg = resize_rgba(&src, None, iw, ih, lanczos)?;
            image::imageops::overlay(&mut bg, &fg, ((fw - iw) / 2) as i64, ((fh - ih) / 2) as i64);
            bg
        }
    };
    let px = if o.format == Format::Jpg || !out.pixels().any(|p| p[3] < 255) {
        let [r, g, b] = hex_rgb(&o.bg);
        let mut rgb = Vec::with_capacity((fw * fh * 3) as usize);
        for p in out.pixels() {
            let a = p[3] as u32;
            for (c, bgc) in [r, g, b].into_iter().enumerate() {
                rgb.push(((p[c] as u32 * a + bgc as u32 * (255 - a) + 127) / 255) as u8);
            }
        }
        Pixels::Rgb(
            RgbImage::from_raw(fw, fh, rgb).ok_or_else(|| Error::Engine("bad canvas".into()))?,
        )
    } else {
        Pixels::Rgba(out)
    };
    encode(&px, o.format, o.quality, 2)
}

#[derive(Debug, Serialize)]
pub struct Probe {
    pub width: u32,
    pub height: u32,
    /// Small JPEG for the file list.
    #[serde(skip)]
    pub thumb: Vec<u8>,
}

/// Size (as displayed, orientation applied) and a 104 px thumbnail.
pub fn probe(bytes: &[u8]) -> Result<Probe, Error> {
    probe_at(bytes, 104)
}

/// The same with the thumbnail's longest side `side` px (the tool screen's preview asks for a big one).
pub fn probe_at(bytes: &[u8], side: u32) -> Result<Probe, Error> {
    let img = decode(bytes)?;
    let (tw, th) = fit(img.width(), img.height(), side.clamp(16, 2048));
    let px = prepare(&img, Format::Jpg, tw, th)?;
    Ok(Probe {
        width: img.width(),
        height: img.height(),
        thumb: encode(&px, Format::Jpg, if side > 104 { 82 } else { 70 }, 1)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgb, Rgba};

    /// A photo-like gradient with noise, so encoders have real work.
    fn sample(w: u32, h: u32) -> Vec<u8> {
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

    #[test]
    fn fit_keeps_aspect_and_never_enlarges() {
        assert_eq!(fit(4000, 3000, 1920), (1920, 1440));
        assert_eq!(fit(3000, 4000, 1920), (1440, 1920));
        assert_eq!(fit(800, 600, 1920), (800, 600));
        assert_eq!(fit(800, 600, 0), (800, 600));
        assert_eq!(fit(10000, 1, 100), (100, 1));
    }

    #[test]
    fn every_format_round_trips_at_the_right_size() {
        let src = sample(640, 480);
        for format in [Format::Jpg, Format::Webp, Format::Png] {
            let out = compress(
                &src,
                &CompressOpts {
                    quality: 75,
                    format,
                    max_side: 320,
                },
            )
            .unwrap();
            let back = image::load_from_memory(&out).unwrap();
            assert_eq!((back.width(), back.height()), (320, 240), "{format:?}");
        }
    }

    #[test]
    fn jpeg_is_smaller_than_the_png_source_and_estimate_is_close() {
        let src = sample(1200, 900);
        let o = CompressOpts {
            quality: 70,
            format: Format::Jpg,
            max_side: 0,
        };
        let real = compress(&src, &o).unwrap().len() as f64;
        assert!(real < src.len() as f64);
        let est = estimate(&src, &o).unwrap() as f64;
        assert!(
            est / real > 0.4 && est / real < 2.5,
            "estimate {est} vs real {real}"
        );
    }

    #[test]
    fn exif_orientation_is_applied() {
        // A 4×2 JPEG tagged "rotate 90°" must come out 2×4.
        let jpeg = {
            let mut c = Cursor::new(Vec::new());
            RgbImage::from_pixel(4, 2, Rgb([200, 10, 10]))
                .write_to(&mut c, ImageFormat::Jpeg)
                .unwrap();
            c.into_inner()
        };
        // APP1 Exif, big-endian TIFF, one IFD entry: Orientation (0x0112) SHORT = 6.
        let tiff: [u8; 26] = [
            b'M', b'M', 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0,
            0,
        ];
        let mut app1 = vec![0xFF, 0xE1];
        let len = (2 + 6 + tiff.len()) as u16;
        app1.extend_from_slice(&len.to_be_bytes());
        app1.extend_from_slice(b"Exif\0\0");
        app1.extend_from_slice(&tiff);
        let mut tagged = jpeg[..2].to_vec();
        tagged.extend_from_slice(&app1);
        tagged.extend_from_slice(&jpeg[2..]);
        let p = probe(&tagged).unwrap();
        assert_eq!((p.width, p.height), (2, 4));
    }

    #[test]
    fn transparent_png_to_jpeg_is_white_not_black() {
        let img = RgbaImage::from_pixel(8, 8, Rgba([0, 0, 0, 0]));
        let mut c = Cursor::new(Vec::new());
        img.write_to(&mut c, ImageFormat::Png).unwrap();
        let out = compress(
            &c.into_inner(),
            &CompressOpts {
                quality: 90,
                format: Format::Jpg,
                max_side: 0,
            },
        )
        .unwrap();
        let px = image::load_from_memory(&out).unwrap().to_rgb8();
        assert!(px.get_pixel(4, 4)[0] > 240);
    }

    #[test]
    fn canvas_makes_the_exact_frame_in_every_mode() {
        let src = sample(900, 600);
        for mode in [FitMode::Cover, FitMode::Contain, FitMode::Blur] {
            for focus in [Focus::Top, Focus::Center, Focus::Bottom] {
                let o = CanvasOpts {
                    width: 1080,
                    height: 1920,
                    mode,
                    focus,
                    bg: "#112233".into(),
                    format: Format::Jpg,
                    quality: 85,
                };
                let back = image::load_from_memory(&canvas(&src, &o).unwrap()).unwrap();
                assert_eq!(
                    (back.width(), back.height()),
                    (1080, 1920),
                    "{mode:?} {focus:?}"
                );
            }
        }
        // Contain on a solid color leaves bands of that color above and below a wide photo.
        let o = CanvasOpts {
            width: 400,
            height: 400,
            mode: FitMode::Contain,
            focus: Focus::Center,
            bg: "#ff0000".into(),
            format: Format::Png,
            quality: 90,
        };
        let px = image::load_from_memory(&canvas(&src, &o).unwrap())
            .unwrap()
            .to_rgb8();
        assert_eq!(px.get_pixel(200, 5).0, [255, 0, 0]);
    }

    #[test]
    fn junk_and_huge_inputs_are_user_errors() {
        assert!(matches!(
            compress(
                b"not a photo",
                &CompressOpts {
                    quality: 80,
                    format: Format::Jpg,
                    max_side: 0
                }
            ),
            Err(Error::User(_))
        ));
        // A PNG header claiming 100,000 × 100,000.
        let mut png = vec![
            0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, b'I', b'H', b'D', b'R',
        ];
        png.extend_from_slice(&100_000u32.to_be_bytes());
        png.extend_from_slice(&100_000u32.to_be_bytes());
        png.extend_from_slice(&[8, 2, 0, 0, 0, 0, 0, 0, 0]);
        assert!(matches!(decode(&png), Err(Error::User(_))));
    }
}
