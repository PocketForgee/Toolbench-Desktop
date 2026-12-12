//! Many photos into one (stitch, grid, collage, sprite sheet, mosaic, animated GIF, print sheets)
//! and one photo into many (grid tiles, GIF frames, icon sets).

use std::io::{Cursor, Write};

use image::codecs::gif::{GifDecoder, GifEncoder, Repeat};
use image::{AnimationDecoder, Delay, Frame, Rgba, RgbaImage, imageops};
use serde::Deserialize;
use zip::ZipWriter;
use zip::write::SimpleFileOptions;

use crate::Error;
use crate::image::{Format, decode, encode_rgba, hex_rgb, resize_lanczos};

const MAX_OUT: u64 = 64 << 20;

fn user(m: &str) -> Error {
    Error::User(m.into())
}

fn rgba(b: &[u8]) -> Result<RgbaImage, Error> {
    let img = decode(b)?;
    if img.width() as u64 * img.height() as u64 > MAX_OUT {
        return Err(user(
            "One of the photos has too many pixels (the limit is 67 megapixels).",
        ));
    }
    Ok(img.to_rgba8())
}

fn bg(s: &str) -> Rgba<u8> {
    if s.trim().is_empty() || s == "transparent" {
        return Rgba([0, 0, 0, 0]);
    }
    let c = hex_rgb(s);
    Rgba([c[0], c[1], c[2], 255])
}

fn check_size(w: u64, h: u64) -> Result<(), Error> {
    if w == 0 || h == 0 {
        return Err(user("Nothing to lay out."));
    }
    if w * h > MAX_OUT {
        return Err(user(
            "The result would be over 67 megapixels. Pick fewer photos or a smaller size.",
        ));
    }
    Ok(())
}

fn scale_to(img: &RgbaImage, w: u32, h: u32) -> Result<RgbaImage, Error> {
    if img.dimensions() == (w, h) {
        Ok(img.clone())
    } else {
        resize_lanczos(img, None, w.max(1), h.max(1))
    }
}

/// `img` scaled to fill (cover) or fit inside (contain) a w × h cell, centred on `fill`.
fn into_cell(
    img: &RgbaImage,
    w: u32,
    h: u32,
    cover: bool,
    fill: Rgba<u8>,
) -> Result<RgbaImage, Error> {
    let (iw, ih) = (img.width() as f64, img.height() as f64);
    let s = if cover {
        (w as f64 / iw).max(h as f64 / ih)
    } else {
        (w as f64 / iw).min(h as f64 / ih)
    };
    let (sw, sh) = (
        (iw * s).round().max(1.0) as u32,
        (ih * s).round().max(1.0) as u32,
    );
    let scaled = scale_to(img, sw, sh)?;
    let mut cell = RgbaImage::from_pixel(w, h, fill);
    imageops::overlay(
        &mut cell,
        &scaled,
        (w as i64 - sw as i64) / 2,
        (h as i64 - sh as i64) / 2,
    );
    Ok(cell)
}

#[derive(Debug, Clone, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Compose {
    /// One under another (vertical) or side by side, each scaled to the same width or height.
    Stitch {
        vertical: bool,
        /// Gap in pixels.
        #[serde(default)]
        gap: u32,
        #[serde(default)]
        bg: String,
        /// Common width (vertical) or height; 0 = the smallest of the photos.
        #[serde(default)]
        size: u32,
    },
    /// Equal cells in rows: contact sheets, collages, sprite sheets.
    Grid {
        /// 0 = as square a grid as fits the count.
        #[serde(default)]
        cols: u32,
        cell_w: u32,
        cell_h: u32,
        #[serde(default)]
        gap: u32,
        #[serde(default)]
        bg: String,
        /// Fill each cell (cropping) rather than fit inside it.
        #[serde(default)]
        cover: bool,
        /// A collage: the whole picture is this size; cells share it, and a short last row widens to fill.
        #[serde(default)]
        fit_to: Option<[u32; 2]>,
    },
    /// The first photo rebuilt from small copies of all the others (or of itself if alone).
    Mosaic { cols: u32, tile: u32, tint: f32 },
    /// Copies of each photo at a real-world size on a page, with cut gaps: ID photos, 4×6 prints.
    Sheet {
        page_w_mm: f32,
        page_h_mm: f32,
        photo_w_mm: f32,
        photo_h_mm: f32,
        #[serde(default = "dpi300")]
        dpi: u32,
        #[serde(default)]
        gap_mm: f32,
        /// Fill the page with copies of the first photo instead of one of each.
        #[serde(default)]
        repeat: bool,
    },
}

fn dpi300() -> u32 {
    300
}

/// Lays out `n` photos, loading each with `load(i)` and shrinking it at once, so a big batch never
/// sits in memory at full size. The result is encoded by the caller.
pub fn compose(
    n: usize,
    mut load: impl FnMut(usize) -> Result<Vec<u8>, Error>,
    c: &Compose,
) -> Result<RgbaImage, Error> {
    if n == 0 {
        return Err(user("Pick some photos first."));
    }
    if n > 400 {
        return Err(user("That's more than 400 photos; pick fewer."));
    }
    let cap = match c {
        Compose::Stitch { .. } => 4096,
        Compose::Grid {
            cell_w,
            cell_h,
            fit_to,
            ..
        } => fit_to.map_or((*cell_w).max(*cell_h).clamp(8, 8192) * 2, |[w, h]| {
            w.max(h).min(8192)
        }),
        Compose::Mosaic { .. } => 2048,
        Compose::Sheet { .. } => 2400,
    };
    let pics: Vec<RgbaImage> = (0..n)
        .map(|i| {
            let img = rgba(&load(i)?)?;
            let (w, h) = crate::image::fit(img.width(), img.height(), cap);
            if (w, h) == img.dimensions() {
                Ok(img)
            } else {
                resize_lanczos(&img, None, w, h)
            }
        })
        .collect::<Result<_, Error>>()?;
    match c {
        Compose::Stitch {
            vertical,
            gap,
            bg: b,
            size,
        } => {
            let along = |i: &RgbaImage| if *vertical { i.width() } else { i.height() };
            let common = if *size > 0 {
                (*size).min(16_384)
            } else {
                pics.iter().map(along).min().unwrap_or(1)
            };
            let scaled: Vec<RgbaImage> = pics
                .iter()
                .map(|p| {
                    let (w, h) = (p.width() as f64, p.height() as f64);
                    if *vertical {
                        scale_to(p, common, (h * common as f64 / w).round() as u32)
                    } else {
                        scale_to(p, (w * common as f64 / h).round() as u32, common)
                    }
                })
                .collect::<Result<_, _>>()?;
            let total: u64 = scaled
                .iter()
                .map(|s| if *vertical { s.height() } else { s.width() } as u64)
                .sum::<u64>()
                + *gap as u64 * (scaled.len() as u64 - 1);
            let (w, h) = if *vertical {
                (common as u64, total)
            } else {
                (total, common as u64)
            };
            check_size(w, h)?;
            let mut out = RgbaImage::from_pixel(w as u32, h as u32, bg(b));
            let mut at = 0i64;
            for s in &scaled {
                if *vertical {
                    imageops::overlay(&mut out, s, 0, at);
                    at += s.height() as i64 + *gap as i64;
                } else {
                    imageops::overlay(&mut out, s, at, 0);
                    at += s.width() as i64 + *gap as i64;
                }
            }
            Ok(out)
        }
        Compose::Grid {
            cols,
            cell_w,
            cell_h,
            gap,
            bg: b,
            cover,
            fit_to,
        } => {
            let n = pics.len() as u32;
            let fill = bg(b);
            if let Some([fw, fh]) = *fit_to {
                let (fw, fh) = (fw.clamp(64, 8192), fh.clamp(64, 8192));
                check_size(fw as u64, fh as u64)?;
                // Auto: the column count that makes cells closest to square.
                let cols = if *cols == 0 {
                    (1..=n)
                        .min_by(|&a, &b| {
                            let ratio = |c: u32| {
                                ((fw as f64 / c as f64) / (fh as f64 / n.div_ceil(c) as f64))
                                    .ln()
                                    .abs()
                            };
                            ratio(a).total_cmp(&ratio(b))
                        })
                        .unwrap_or(1)
                } else {
                    (*cols).min(n)
                };
                let rows = n.div_ceil(cols);
                if (cols + 1) * gap >= fw || (rows + 1) * gap >= fh {
                    return Err(user("The border is too wide for that many photos."));
                }
                let ch = (fh - (rows + 1) * gap) / rows;
                let mut out = RgbaImage::from_pixel(fw, fh, fill);
                for r in 0..rows {
                    let in_row = (n - r * cols).min(cols);
                    let cw = (fw - (in_row + 1) * gap) / in_row;
                    for k in 0..in_row {
                        let cell = into_cell(&pics[(r * cols + k) as usize], cw, ch, *cover, fill)?;
                        imageops::replace(
                            &mut out,
                            &cell,
                            (*gap + k * (cw + *gap)) as i64,
                            (*gap + r * (ch + *gap)) as i64,
                        );
                    }
                }
                return Ok(out);
            }
            let cols = if *cols == 0 {
                (n as f64).sqrt().ceil() as u32
            } else {
                (*cols).min(n.max(1))
            }
            .max(1);
            let rows = n.div_ceil(cols);
            let (cw, ch) = ((*cell_w).clamp(8, 8192), (*cell_h).clamp(8, 8192));
            let (w, h) = (
                cols as u64 * cw as u64 + (cols as u64 + 1) * *gap as u64,
                rows as u64 * ch as u64 + (rows as u64 + 1) * *gap as u64,
            );
            check_size(w, h)?;
            let mut out = RgbaImage::from_pixel(w as u32, h as u32, fill);
            for (i, p) in pics.iter().enumerate() {
                let (cx, cy) = (i as u32 % cols, i as u32 / cols);
                let cell = into_cell(p, cw, ch, *cover, fill)?;
                imageops::replace(
                    &mut out,
                    &cell,
                    (*gap + cx * (cw + *gap)) as i64,
                    (*gap + cy * (ch + *gap)) as i64,
                );
            }
            Ok(out)
        }
        Compose::Mosaic { cols, tile, tint } => {
            let (cols, tile) = ((*cols).clamp(10, 200), (*tile).clamp(8, 128));
            let target = &pics[0];
            let rows = ((target.height() as f64 / target.width() as f64) * cols as f64)
                .round()
                .max(1.0) as u32;
            check_size(cols as u64 * tile as u64, rows as u64 * tile as u64)?;
            let sources = if pics.len() > 1 {
                &pics[1..]
            } else {
                &pics[..]
            };
            let tiles: Vec<(RgbaImage, [f32; 3])> = sources
                .iter()
                .map(|p| {
                    let t = into_cell(p, tile, tile, true, Rgba([0, 0, 0, 255]))?;
                    let m = mean(&t);
                    Ok((t, m))
                })
                .collect::<Result<_, Error>>()?;
            let small = scale_to(target, cols, rows)?;
            let tint = tint.clamp(0.0, 1.0);
            let mut out = RgbaImage::new(cols * tile, rows * tile);
            for (x, y, p) in small.enumerate_pixels() {
                let want = [p[0] as f32, p[1] as f32, p[2] as f32];
                let (t, m) = tiles
                    .iter()
                    .min_by(|a, b| d2(&a.1, &want).total_cmp(&d2(&b.1, &want)))
                    .expect("at least one tile");
                let mut cell = t.clone();
                // Shift the tile towards the wanted colour so the big picture reads.
                for q in cell.pixels_mut() {
                    for c in 0..3 {
                        q[c] = (q[c] as f32 + (want[c] - m[c]) * tint)
                            .round()
                            .clamp(0.0, 255.0) as u8;
                    }
                }
                imageops::replace(&mut out, &cell, (x * tile) as i64, (y * tile) as i64);
            }
            Ok(out)
        }
        Compose::Sheet {
            page_w_mm,
            page_h_mm,
            photo_w_mm,
            photo_h_mm,
            dpi,
            gap_mm,
            repeat,
        } => {
            let dpi = (*dpi).clamp(72, 600) as f32;
            let px = |mm: f32| (mm / 25.4 * dpi).round() as u32;
            let vals = [*page_w_mm, *page_h_mm, *photo_w_mm, *photo_h_mm, *gap_mm];
            if !vals.iter().all(|v| v.is_finite() && *v >= 0.0) || vals[..4].contains(&0.0) {
                return Err(user("Give the page and photo sizes in millimetres."));
            }
            let (pw, ph, fw, fh, gap) = (
                px(*page_w_mm),
                px(*page_h_mm),
                px(*photo_w_mm).max(1),
                px(*photo_h_mm).max(1),
                px(*gap_mm),
            );
            check_size(pw as u64, ph as u64)?;
            let fits = |page: u32, item: u32| {
                if item + 2 * gap > page {
                    0
                } else {
                    (page - gap) / (item + gap)
                }
            };
            let (cols, rows) = (fits(pw, fw), fits(ph, fh));
            if cols == 0 || rows == 0 {
                return Err(user("The photo is bigger than the page."));
            }
            let slots = (cols * rows) as usize;
            let count = if *repeat {
                slots
            } else {
                pics.len().min(slots)
            };
            if !*repeat && pics.len() > slots {
                return Err(Error::User(format!(
                    "Only {slots} photos of that size fit on one page; pick fewer."
                )));
            }
            // Centre the block of photos on the page.
            let (bw, bh) = (cols * fw + (cols - 1) * gap, rows * fh + (rows - 1) * gap);
            let (ox, oy) = ((pw - bw) / 2, (ph - bh) / 2);
            let mut out = RgbaImage::from_pixel(pw, ph, Rgba([255, 255, 255, 255]));
            let cache: Vec<RgbaImage> = if *repeat {
                vec![into_cell(
                    &pics[0],
                    fw,
                    fh,
                    true,
                    Rgba([255, 255, 255, 255]),
                )?]
            } else {
                pics.iter()
                    .map(|p| into_cell(p, fw, fh, true, Rgba([255, 255, 255, 255])))
                    .collect::<Result<_, _>>()?
            };
            for i in 0..count {
                let (cx, cy) = (i as u32 % cols, i as u32 / cols);
                let (x, y) = (ox + cx * (fw + gap), oy + cy * (fh + gap));
                imageops::replace(
                    &mut out,
                    &cache[if *repeat { 0 } else { i }],
                    x as i64,
                    y as i64,
                );
                // Thin grey cut marks round each photo.
                for k in 0..fw {
                    for yy in [y.saturating_sub(1), (y + fh).min(ph - 1)] {
                        out.put_pixel((x + k).min(pw - 1), yy, Rgba([200, 200, 200, 255]));
                    }
                }
                for k in 0..fh {
                    for xx in [x.saturating_sub(1), (x + fw).min(pw - 1)] {
                        out.put_pixel(xx, (y + k).min(ph - 1), Rgba([200, 200, 200, 255]));
                    }
                }
            }
            Ok(out)
        }
    }
}

fn mean(img: &RgbaImage) -> [f32; 3] {
    let mut s = [0f64; 3];
    for p in img.pixels() {
        (0..3).for_each(|c| s[c] += p[c] as f64);
    }
    let n = (img.width() * img.height()).max(1) as f64;
    s.map(|v| (v / n) as f32)
}

fn d2(a: &[f32; 3], b: &[f32; 3]) -> f32 {
    (0..3).map(|c| (a[c] - b[c]).powi(2)).sum()
}

/// An animated GIF: every photo fitted into the same box (the first photo's shape, longest side `side`).
pub fn gif(
    n: usize,
    mut load: impl FnMut(usize) -> Result<Vec<u8>, Error>,
    side: u32,
    delay_ms: u32,
    looped: bool,
) -> Result<Vec<u8>, Error> {
    if n < 2 {
        return Err(user("Pick at least two photos to animate."));
    }
    if n > 300 {
        return Err(user("That's more than 300 frames; pick fewer."));
    }
    let first = rgba(&load(0)?)?;
    let (w, h) = crate::image::fit(first.width(), first.height(), side.clamp(16, 1080));
    let mut out = Vec::new();
    {
        let mut enc = GifEncoder::new_with_speed(&mut out, 10);
        enc.set_repeat(if looped {
            Repeat::Infinite
        } else {
            Repeat::Finite(0)
        })
        .map_err(|e| Error::Engine(e.to_string()))?;
        let delay = Delay::from_numer_denom_ms(delay_ms.clamp(20, 10_000), 1);
        for i in 0..n {
            let img = if i == 0 {
                first.clone()
            } else {
                rgba(&load(i)?)?
            };
            let frame = into_cell(&img, w, h, false, Rgba([255, 255, 255, 255]))?;
            enc.encode_frame(Frame::from_parts(frame, 0, 0, delay))
                .map_err(|e| Error::Engine(e.to_string()))?;
        }
    }
    Ok(out)
}

/// Cuts a photo into rows × cols equal tiles, left to right, top to bottom.
pub fn split(img: &RgbaImage, rows: u32, cols: u32) -> Result<Vec<RgbaImage>, Error> {
    if !(1..=20).contains(&rows) || !(1..=20).contains(&cols) || rows * cols < 2 {
        return Err(user(
            "Pick from 1 to 20 rows and columns, at least two tiles.",
        ));
    }
    let (w, h) = img.dimensions();
    if w < cols || h < rows {
        return Err(user("The photo is too small for that many tiles."));
    }
    let mut out = Vec::with_capacity((rows * cols) as usize);
    for r in 0..rows {
        for c in 0..cols {
            let (x0, x1) = (c * w / cols, (c + 1) * w / cols);
            let (y0, y1) = (r * h / rows, (r + 1) * h / rows);
            out.push(imageops::crop_imm(img, x0, y0, x1 - x0, y1 - y0).to_image());
        }
    }
    Ok(out)
}

/// Every frame of an animated GIF, as whole pictures (each frame drawn over the last as the GIF says).
pub fn gif_frames(b: &[u8], max: usize) -> Result<Vec<(RgbaImage, u32)>, Error> {
    let dec = GifDecoder::new(Cursor::new(b)).map_err(|_| user("Not a GIF, or a damaged one."))?;
    let mut out = Vec::new();
    for f in dec.into_frames() {
        let f = f.map_err(|e| Error::User(format!("The GIF is damaged: {e}")))?;
        let (n, d) = f.delay().numer_denom_ms();
        out.push((f.into_buffer(), n / d.max(1)));
        if out.len() >= max {
            break;
        }
    }
    if out.is_empty() {
        return Err(user("This GIF has no frames."));
    }
    Ok(out)
}

/// A ZIP that keeps folders ("android/mipmap-hdpi/ic_launcher.png").
pub fn zip_tree(files: &[(String, Vec<u8>)]) -> Result<Vec<u8>, Error> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, bytes) in files {
        let opts = SimpleFileOptions::default().compression_method(if name.ends_with(".png") {
            zip::CompressionMethod::Stored
        } else {
            zip::CompressionMethod::Deflated
        });
        zip.start_file(name.as_str(), opts)
            .map_err(|e| Error::Engine(e.to_string()))?;
        zip.write_all(bytes)?;
    }
    Ok(zip
        .finish()
        .map_err(|e| Error::Engine(e.to_string()))?
        .into_inner())
}

/// Square icons at each size, from a photo cropped to its centre square.
pub fn icons(
    b: &[u8],
    set: &[(String, u32)],
    round: bool,
) -> Result<Vec<(String, Vec<u8>)>, Error> {
    let img = rgba(b)?;
    let side = img.width().min(img.height());
    let sq = imageops::crop_imm(
        &img,
        (img.width() - side) / 2,
        (img.height() - side) / 2,
        side,
        side,
    )
    .to_image();
    set.iter()
        .map(|(name, s)| {
            let mut icon = scale_to(&sq, *s, *s)?;
            // Android round launcher icons are named *_round.
            if round || name.contains("_round") {
                let r = *s as f32 / 2.0;
                for (x, y, p) in icon.enumerate_pixels_mut() {
                    let d = ((x as f32 + 0.5 - r).powi(2) + (y as f32 + 0.5 - r).powi(2)).sqrt();
                    p[3] = (p[3] as f32 * (r - d + 0.5).clamp(0.0, 1.0)) as u8;
                }
            }
            Ok((
                name.clone(),
                encode_rgba(&icon, Format::Png, 90, "#ffffff")?,
            ))
        })
        .collect()
}

/// One .ico holding several sizes (16, 32, 48 for a favicon).
pub fn multi_ico(b: &[u8], sizes: &[u32]) -> Result<Vec<u8>, Error> {
    use image::codecs::ico::{IcoEncoder, IcoFrame};
    let img = rgba(b)?;
    let side = img.width().min(img.height());
    let sq = imageops::crop_imm(
        &img,
        (img.width() - side) / 2,
        (img.height() - side) / 2,
        side,
        side,
    )
    .to_image();
    let frames: Vec<IcoFrame> = sizes
        .iter()
        .map(|&s| {
            let icon = scale_to(&sq, s, s)?;
            IcoFrame::as_png(icon.as_raw(), s, s, image::ExtendedColorType::Rgba8)
                .map_err(|e| Error::Engine(e.to_string()))
        })
        .collect::<Result<_, _>>()?;
    let mut out = Vec::new();
    IcoEncoder::new(&mut out)
        .encode_images(&frames)
        .map_err(|e| Error::Engine(e.to_string()))?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(pics: &[Vec<u8>], c: &Compose) -> Result<RgbaImage, Error> {
        compose(pics.len(), |i| Ok(pics[i].clone()), c)
    }

    fn png(w: u32, h: u32, c: [u8; 3]) -> Vec<u8> {
        encode_rgba(
            &RgbaImage::from_pixel(w, h, Rgba([c[0], c[1], c[2], 255])),
            Format::Png,
            90,
            "#fff",
        )
        .unwrap()
    }

    #[test]
    fn stitch_matches_widths() {
        let out = at(
            &[png(100, 50, [255, 0, 0]), png(200, 200, [0, 0, 255])],
            &Compose::Stitch {
                vertical: true,
                gap: 4,
                bg: "#ffffff".into(),
                size: 0,
            },
        )
        .unwrap();
        assert_eq!(out.dimensions(), (100, 50 + 4 + 100));
        let side = at(
            &[png(100, 50, [255, 0, 0]), png(200, 200, [0, 0, 255])],
            &Compose::Stitch {
                vertical: false,
                gap: 0,
                bg: String::new(),
                size: 0,
            },
        )
        .unwrap();
        assert_eq!(side.dimensions(), (100 + 50, 50));
    }

    #[test]
    fn grid_and_sheet_sizes() {
        let pics: Vec<_> = (0..5).map(|i| png(60, 40, [i * 40, 0, 0])).collect();
        let g = at(
            &pics,
            &Compose::Grid {
                cols: 0,
                cell_w: 30,
                cell_h: 30,
                gap: 2,
                bg: "#000000".into(),
                cover: true,
                fit_to: None,
            },
        )
        .unwrap();
        assert_eq!(g.dimensions(), (3 * 30 + 4 * 2, 2 * 30 + 3 * 2));
        // 35 × 45 mm on 4 × 6 in at 300 dpi: 1200 × 1800 px, 2 × 3 photos with a 2 mm gap... at least 4.
        let s = at(
            &pics[..1],
            &Compose::Sheet {
                page_w_mm: 101.6,
                page_h_mm: 152.4,
                photo_w_mm: 35.0,
                photo_h_mm: 45.0,
                dpi: 300,
                gap_mm: 2.0,
                repeat: true,
            },
        )
        .unwrap();
        assert_eq!(s.dimensions(), (1200, 1800));
        assert!(
            at(
                &pics[..1],
                &Compose::Sheet {
                    page_w_mm: 30.0,
                    page_h_mm: 30.0,
                    photo_w_mm: 35.0,
                    photo_h_mm: 45.0,
                    dpi: 300,
                    gap_mm: 0.0,
                    repeat: true
                }
            )
            .is_err()
        );
    }

    #[test]
    fn collage_fills_its_frame() {
        let pics: Vec<_> = (0..5).map(|i| png(60, 40, [i * 40, 0, 0])).collect();
        let c = Compose::Grid {
            cols: 0,
            cell_w: 0,
            cell_h: 0,
            gap: 10,
            bg: "#ffffff".into(),
            cover: true,
            fit_to: Some([1000, 1000]),
        };
        let out = at(&pics, &c).unwrap();
        assert_eq!(out.dimensions(), (1000, 1000));
        // The bottom-right corner area is a photo (the short last row widened), not background.
        assert_ne!(out.get_pixel(980, 980), &Rgba([255, 255, 255, 255]));
    }

    #[test]
    fn mosaic_and_gif() {
        let pics = vec![
            png(80, 60, [200, 100, 50]),
            png(20, 20, [0, 0, 0]),
            png(20, 20, [255, 255, 255]),
        ];
        let m = at(
            &pics,
            &Compose::Mosaic {
                cols: 10,
                tile: 8,
                tint: 0.3,
            },
        )
        .unwrap();
        assert_eq!(m.dimensions(), (80, 64));
        let g = gif(pics.len(), |i| Ok(pics[i].clone()), 64, 200, true).unwrap();
        let frames = gif_frames(&g, 100).unwrap();
        assert_eq!(frames.len(), 3);
        assert_eq!(frames[0].0.dimensions(), (64, 48));
        assert!(gif(1, |i| Ok(pics[i].clone()), 64, 200, true).is_err());
    }

    #[test]
    fn split_and_icons() {
        let img = RgbaImage::from_pixel(301, 100, Rgba([1, 2, 3, 255]));
        let t = split(&img, 1, 3).unwrap();
        assert_eq!(t.iter().map(|t| t.width()).sum::<u32>(), 301);
        assert!(split(&img, 1, 1).is_err());
        let b = png(64, 40, [10, 200, 30]);
        let set = icons(&b, &[("a/b.png".into(), 32), ("c.png".into(), 16)], true).unwrap();
        assert_eq!(decode(&set[0].1).unwrap().width(), 32);
        let ico = multi_ico(&b, &[16, 32, 48]).unwrap();
        assert_eq!(&ico[..4], &[0, 0, 1, 0]);
        assert_eq!(u16::from_le_bytes([ico[4], ico[5]]), 3);
        let z = zip_tree(&set).unwrap();
        assert_eq!(&z[..2], b"PK");
    }
}
