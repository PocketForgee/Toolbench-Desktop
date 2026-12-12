//! Reading a photo rather than changing it: ASCII art, its main colours, its histogram, and the
//! difference between two photos. Each returns text (for the screen) and usually a picture.

use image::{Rgba, RgbaImage, imageops};

use crate::Error;
use crate::image::{Format, decode, encode_rgba, resize_lanczos};

fn user(m: &str) -> Error {
    Error::User(m.into())
}

fn rgba(bytes: &[u8]) -> Result<RgbaImage, Error> {
    let img = decode(bytes)?;
    if img.width() as u64 * img.height() as u64 > 64 << 20 {
        return Err(user(
            "This photo has too many pixels (the limit is 67 megapixels).",
        ));
    }
    Ok(img.to_rgba8())
}

/// A copy whose longest side is at most `side` (never enlarged).
fn small(img: &RgbaImage, side: u32) -> Result<RgbaImage, Error> {
    let (w, h) = img.dimensions();
    if w.max(h) <= side {
        return Ok(img.clone());
    }
    let (w, h) = crate::image::fit(w, h, side);
    resize_lanczos(img, None, w, h)
}

fn luma(p: &Rgba<u8>) -> f32 {
    0.299 * p[0] as f32 + 0.587 * p[1] as f32 + 0.114 * p[2] as f32
}

/// Text art `cols` characters wide; letters are about twice as tall as wide, so rows are halved.
/// `ramp` runs from dark to light; transparent pixels count as light.
pub fn ascii(bytes: &[u8], cols: u32, ramp: &str, invert: bool) -> Result<String, Error> {
    let ramp: Vec<char> = ramp.chars().collect();
    if ramp.len() < 2 {
        return Err(user("Give at least two characters to draw with."));
    }
    if !(10..=400).contains(&cols) {
        return Err(user("The width must be from 10 to 400 characters."));
    }
    let img = rgba(bytes)?;
    let rows = ((img.height() as f64 / img.width() as f64) * cols as f64 * 0.5)
        .round()
        .max(1.0) as u32;
    let img = imageops::resize(&img, cols, rows.min(1000), imageops::FilterType::Triangle);
    let n = ramp.len() - 1;
    let mut out = String::with_capacity(((cols + 1) * rows) as usize);
    for y in 0..img.height() {
        for x in 0..img.width() {
            let p = img.get_pixel(x, y);
            let a = p[3] as f32 / 255.0;
            let mut v = (luma(p) * a + 255.0 * (1.0 - a)) / 255.0;
            if invert {
                v = 1.0 - v;
            }
            out.push(ramp[(v * n as f32).round() as usize]);
        }
        out.push('\n');
    }
    Ok(out)
}

/// The `n` main colours, most common first, as (rgb, share 0–1), plus a swatch strip PNG.
/// A colour and its share of the picture, 0–1.
pub type Share = ([u8; 3], f64);

pub fn palette(bytes: &[u8], n: usize) -> Result<(Vec<Share>, Vec<u8>), Error> {
    if !(2..=32).contains(&n) {
        return Err(user("Pick from 2 to 32 colours."));
    }
    let img = small(&rgba(bytes)?, 256)?;
    // Opaque pixels only: a cut-out's transparent corners are not one of its colours.
    let raw: Vec<u8> = img
        .pixels()
        .filter(|p| p[3] >= 128)
        .flat_map(|p| [p[0], p[1], p[2], 255])
        .collect();
    if raw.len() < 4 * 4 {
        return Err(user(
            "This picture is see-through; there are no colours to read.",
        ));
    }
    let nq = color_quant::NeuQuant::new(10, n, &raw);
    let map = nq.color_map_rgb();
    let mut count = vec![0usize; n];
    for px in raw.as_chunks::<4>().0 {
        count[nq.index_of(px)] += 1;
    }
    let total = (raw.len() / 4) as f64;
    let mut list: Vec<Share> = (0..n)
        .filter(|&i| count[i] > 0)
        .map(|i| {
            (
                [map[i * 3], map[i * 3 + 1], map[i * 3 + 2]],
                count[i] as f64 / total,
            )
        })
        .collect();
    list.sort_by(|a, b| b.1.total_cmp(&a.1));
    // Near-identical entries (NeuQuant can split one colour) are merged.
    let mut merged: Vec<Share> = Vec::new();
    for (c, s) in list {
        match merged.iter_mut().find(|(m, _)| {
            (0..3)
                .map(|k| (m[k] as i32 - c[k] as i32).pow(2))
                .sum::<i32>()
                < 64
        }) {
            Some(m) => m.1 += s,
            None => merged.push((c, s)),
        }
    }
    let cell = 120u32;
    let strip = RgbaImage::from_fn(cell * merged.len() as u32, cell, |x, _| {
        let c = merged[(x / cell) as usize].0;
        Rgba([c[0], c[1], c[2], 255])
    });
    Ok((merged, encode_rgba(&strip, Format::Png, 90, "#ffffff")?))
}

pub struct Histogram {
    pub text: String,
    pub png: Vec<u8>,
}

/// Red, green, blue and brightness counts drawn as a chart, with the figures that say how a photo is exposed.
pub fn histogram(bytes: &[u8]) -> Result<Histogram, Error> {
    let img = rgba(bytes)?;
    let mut h = [[0u64; 256]; 4];
    let mut n = 0u64;
    for p in img.pixels().filter(|p| p[3] > 0) {
        for c in 0..3 {
            h[c][p[c] as usize] += 1;
        }
        h[3][luma(p).round() as usize] += 1;
        n += 1;
    }
    if n == 0 {
        return Err(user("This picture is fully see-through."));
    }
    let l = &h[3];
    let mean = l
        .iter()
        .enumerate()
        .map(|(i, &c)| i as f64 * c as f64)
        .sum::<f64>()
        / n as f64;
    let sd = (l
        .iter()
        .enumerate()
        .map(|(i, &c)| (i as f64 - mean).powi(2) * c as f64)
        .sum::<f64>()
        / n as f64)
        .sqrt();
    let pct = |q: f64| {
        let mut acc = 0u64;
        for (i, &c) in l.iter().enumerate() {
            acc += c;
            if acc as f64 >= q * n as f64 {
                return i;
            }
        }
        255
    };
    let (p1, median, p99) = (pct(0.01), pct(0.5), pct(0.99));
    let dark = l[..=4].iter().sum::<u64>() as f64 / n as f64 * 100.0;
    let bright = l[251..].iter().sum::<u64>() as f64 / n as f64 * 100.0;
    let verdict = if dark > 5.0 && bright > 5.0 {
        "Very contrasty: both shadows and highlights are clipped."
    } else if dark > 5.0 {
        "Shadows are clipped (pure black areas)."
    } else if bright > 5.0 {
        "Highlights are clipped (pure white areas)."
    } else if mean < 70.0 {
        "Dark overall (low key or under-exposed)."
    } else if mean > 185.0 {
        "Bright overall (high key or over-exposed)."
    } else if p99 - p1 < 140 {
        "Flat: the tones use only part of the range. Auto Enhance would stretch them."
    } else {
        "Well spread from shadows to highlights."
    };
    let avg = |c: usize| {
        h[c].iter()
            .enumerate()
            .map(|(i, &k)| i as f64 * k as f64)
            .sum::<f64>()
            / n as f64
    };
    let text = format!(
        "{verdict}\n\nBrightness: mean {mean:.0}, median {median}, spread (std dev) {sd:.0}\nRange used (1st to 99th percentile): {p1} to {p99}\nPure black: {dark:.1}% · pure white: {bright:.1}%\nAverage colour: red {:.0}, green {:.0}, blue {:.0}\nPixels counted: {n}",
        avg(0),
        avg(1),
        avg(2)
    );
    // The chart: 512 × 200, a grey brightness area with red, green and blue lines on top.
    let (cw, ch) = (512u32, 200u32);
    let mut chart = RgbaImage::from_pixel(cw, ch, Rgba([250, 250, 250, 255]));
    let peak = h
        .iter()
        .flat_map(|c| c[2..254].iter())
        .copied()
        .max()
        .unwrap_or(1)
        .max(1) as f64;
    let y_of = |v: u64| ch - 1 - ((v as f64 / peak).min(1.0) * (ch - 8) as f64).round() as u32;
    for x in 0..cw {
        let top = y_of(l[(x / 2) as usize]);
        for y in top..ch {
            chart.put_pixel(x, y, Rgba([205, 205, 210, 255]));
        }
    }
    for (c, col) in [(0, [214, 40, 40]), (1, [30, 150, 70]), (2, [40, 90, 220])] {
        let mut prev = y_of(h[c][0]);
        for x in 0..cw {
            let y = y_of(h[c][(x / 2) as usize]);
            for yy in prev.min(y)..=prev.max(y) {
                chart.put_pixel(x, yy, Rgba([col[0], col[1], col[2], 255]));
            }
            prev = y;
        }
    }
    Ok(Histogram {
        text,
        png: encode_rgba(&chart, Format::Png, 90, "#ffffff")?,
    })
}

/// How far apart two photos are, and a picture of where: the first photo greyed, changes in red.
pub fn compare(a: &[u8], b: &[u8]) -> Result<(String, Vec<u8>), Error> {
    let a = rgba(a)?;
    let mut b = rgba(b)?;
    let mut note = String::new();
    if a.dimensions() != b.dimensions() {
        note = format!(
            "\nThe second photo is {}×{} and was scaled to {}×{} to compare.",
            b.width(),
            b.height(),
            a.width(),
            a.height()
        );
        b = resize_lanczos(&b, None, a.width(), a.height())?;
    }
    let (w, h) = a.dimensions();
    let (mut changed, mut sq, mut abs) = (0u64, 0f64, 0f64);
    let mut out = RgbaImage::new(w, h);
    for ((x, y, pa), pb) in a.enumerate_pixels().zip(b.pixels()) {
        let d = (0..4)
            .map(|c| (pa[c] as f64 - pb[c] as f64).abs())
            .fold(0.0, f64::max);
        sq += (0..3)
            .map(|c| (pa[c] as f64 - pb[c] as f64).powi(2))
            .sum::<f64>()
            / 3.0;
        abs += d;
        let g = (luma(pa) * 0.35 + 160.0) as u8;
        out.put_pixel(
            x,
            y,
            if d > 16.0 {
                changed += 1;
                let t = (d / 128.0).min(1.0);
                Rgba([
                    255,
                    (g as f64 * (1.0 - t)) as u8,
                    (g as f64 * (1.0 - t)) as u8,
                    255,
                ])
            } else {
                Rgba([g, g, g, 255])
            },
        );
    }
    let n = (w as u64 * h as u64) as f64;
    let mse = sq / n;
    let psnr = if mse == 0.0 {
        "identical".to_string()
    } else {
        format!("{:.1} dB", 10.0 * (255f64.powi(2) / mse).log10())
    };
    let ssim = ssim(&a, &b);
    let share = changed as f64 / n * 100.0;
    let verdict = if changed == 0 && mse == 0.0 {
        "The two photos are pixel for pixel the same."
    } else if share < 0.1 && ssim > 0.995 {
        "Practically the same: differences are too small to see."
    } else if ssim > 0.95 {
        "Very similar: small changes, marked in red."
    } else if ssim > 0.75 {
        "Similar, with visible changes, marked in red."
    } else {
        "Quite different photos."
    };
    let text = format!(
        "{verdict}\n\nPixels changed (by more than 16 of 255): {share:.2}%\nStructural similarity (SSIM): {ssim:.4} (1 = same)\nPSNR: {psnr}\nAverage largest channel difference: {:.2}{note}",
        abs / n
    );
    Ok((text, encode_rgba(&out, Format::Png, 90, "#ffffff")?))
}

/// Mean SSIM over 8×8 blocks of brightness (Wang et al. 2004 constants).
fn ssim(a: &RgbaImage, b: &RgbaImage) -> f64 {
    let (w, h) = a.dimensions();
    let (c1, c2) = ((0.01f64 * 255.0).powi(2), (0.03f64 * 255.0).powi(2));
    let (mut total, mut blocks) = (0.0, 0u64);
    let step = 8u32;
    for by in (0..h.saturating_sub(step - 1)).step_by(step as usize) {
        for bx in (0..w.saturating_sub(step - 1)).step_by(step as usize) {
            let (mut sa, mut sb, mut saa, mut sbb, mut sab) = (0f64, 0f64, 0f64, 0f64, 0f64);
            for y in by..by + step {
                for x in bx..bx + step {
                    let (u, v) = (
                        luma(a.get_pixel(x, y)) as f64,
                        luma(b.get_pixel(x, y)) as f64,
                    );
                    sa += u;
                    sb += v;
                    saa += u * u;
                    sbb += v * v;
                    sab += u * v;
                }
            }
            let k = (step * step) as f64;
            let (ma, mb) = (sa / k, sb / k);
            let (va, vb, cov) = (saa / k - ma * ma, sbb / k - mb * mb, sab / k - ma * mb);
            total += ((2.0 * ma * mb + c1) * (2.0 * cov + c2))
                / ((ma * ma + mb * mb + c1) * (va + vb + c2));
            blocks += 1;
        }
    }
    if blocks == 0 {
        1.0
    } else {
        total / blocks as f64
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png(img: &RgbaImage) -> Vec<u8> {
        encode_rgba(img, Format::Png, 90, "#ffffff").unwrap()
    }

    #[test]
    fn ascii_shape_and_tones() {
        let img = RgbaImage::from_fn(100, 50, |x, _| {
            if x < 50 {
                Rgba([0, 0, 0, 255])
            } else {
                Rgba([255, 255, 255, 255])
            }
        });
        let t = ascii(&png(&img), 20, "@#. ", false).unwrap();
        let first = t.lines().next().unwrap();
        assert_eq!(first.chars().count(), 20);
        assert_eq!(t.lines().count(), 5);
        assert!(first.starts_with('@') && first.ends_with(' '));
        assert!(ascii(&png(&img), 5, "@ ", false).is_err());
    }

    #[test]
    fn palette_finds_the_two_colours() {
        let img = RgbaImage::from_fn(60, 60, |x, _| {
            if x < 45 {
                Rgba([200, 30, 30, 255])
            } else {
                Rgba([20, 40, 200, 255])
            }
        });
        let (list, strip) = palette(&png(&img), 4).unwrap();
        assert!(list.len() <= 4 && !list.is_empty());
        let c = list[0].0;
        assert!(c[0] > 150 && c[2] < 80, "{list:?}");
        assert!((list[0].1 - 0.75).abs() < 0.08, "{list:?}");
        assert!(decode(&strip).is_ok());
    }

    #[test]
    fn histogram_reads_a_dark_photo() {
        let img = RgbaImage::from_pixel(40, 40, Rgba([10, 10, 10, 255]));
        let h = histogram(&png(&img)).unwrap();
        assert!(
            h.text.contains("Dark") || h.text.contains("black"),
            "{}",
            h.text
        );
        assert_eq!(decode(&h.png).unwrap().width(), 512);
    }

    #[test]
    fn compare_same_and_different() {
        let a = RgbaImage::from_fn(64, 64, |x, y| Rgba([(x * 4) as u8, (y * 4) as u8, 50, 255]));
        let (t, _) = compare(&png(&a), &png(&a)).unwrap();
        assert!(
            t.starts_with("The two photos are pixel for pixel the same"),
            "{t}"
        );
        let mut b = a.clone();
        for y in 0..20 {
            for x in 0..20 {
                b.put_pixel(x, y, Rgba([255, 255, 255, 255]));
            }
        }
        let (t, diff) = compare(&png(&a), &png(&b)).unwrap();
        assert!(t.contains("Pixels changed"), "{t}");
        assert_eq!(decode(&diff).unwrap().to_rgba8().get_pixel(5, 5)[0], 255);
    }
}
