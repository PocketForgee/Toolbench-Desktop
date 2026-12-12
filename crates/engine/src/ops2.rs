//! Pipeline steps that work on part of a photo or reshape it: boxes, inpainting, perspective,
//! seamless tiles and the colour-blindness sheet. Called from `ops::apply`.

use std::collections::VecDeque;

use image::{Rgba, RgbaImage, imageops};

use crate::Error;
use crate::image::resize_lanczos;

fn user(m: &str) -> Error {
    Error::User(m.into())
}

/// A box given as fractions of the frame, in whole pixels, at least 1×1 and inside the photo.
pub(crate) fn boxpx(
    img: &RgbaImage,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
) -> Result<(u32, u32, u32, u32), Error> {
    if ![x, y, w, h].iter().all(|v| v.is_finite()) || w <= 0.0 || h <= 0.0 {
        return Err(user("Mark a box on the photo first."));
    }
    let (iw, ih) = (img.width() as f32, img.height() as f32);
    let x0 = (x.clamp(0.0, 1.0) * iw).floor() as u32;
    let y0 = (y.clamp(0.0, 1.0) * ih).floor() as u32;
    let x1 = ((x + w).clamp(0.0, 1.0) * iw).ceil() as u32;
    let y1 = ((y + h).clamp(0.0, 1.0) * ih).ceil() as u32;
    if x1 <= x0 || y1 <= y0 {
        return Err(user("The box is outside the photo."));
    }
    Ok((x0, y0, x1 - x0, y1 - y0))
}

/// Cuts the box out, hands it to `f`, and pastes the result back (resized to the box if `f` changed its size).
pub(crate) fn in_box(
    mut img: RgbaImage,
    b: (u32, u32, u32, u32),
    f: impl FnOnce(RgbaImage) -> Result<RgbaImage, Error>,
) -> Result<RgbaImage, Error> {
    let (x, y, w, h) = b;
    let sub = imageops::crop_imm(&img, x, y, w, h).to_image();
    let mut out = f(sub)?;
    if out.dimensions() != (w, h) {
        out = resize_lanczos(&out, None, w, h)?;
    }
    imageops::replace(&mut img, &out, x as i64, y as i64);
    Ok(img)
}

/// Fills the box from the pixels around it: rings of averages from the edge inwards, then smoothing.
/// Good for a small logo or date on sky, wall or skin; it can't invent detail behind a big mark.
pub(crate) fn inpaint(mut img: RgbaImage, b: (u32, u32, u32, u32)) -> Result<RgbaImage, Error> {
    let (bx, by, bw, bh) = b;
    let (w, h) = img.dimensions();
    if bw as u64 * bh as u64 * 4 > w as u64 * h as u64 {
        return Err(user(
            "The box covers too much of the photo to fill in. Mark only the watermark.",
        ));
    }
    let inside = |x: u32, y: u32| x >= bx && x < bx + bw && y >= by && y < by + bh;
    let idx = |x: u32, y: u32| ((y - by) * bw + (x - bx)) as usize;
    let mut known = vec![false; (bw * bh) as usize];
    let mut px: Vec<[f32; 4]> = vec![[0.0; 4]; (bw * bh) as usize];
    // Seed the queue with box pixels that touch the outside, then walk inwards (breadth first).
    let mut queue = VecDeque::new();
    let mut queued = vec![false; (bw * bh) as usize];
    for y in by..by + bh {
        for x in bx..bx + bw {
            if x == bx || y == by || x + 1 == bx + bw || y + 1 == by + bh {
                queue.push_back((x, y));
                queued[idx(x, y)] = true;
            }
        }
    }
    let n8 = [
        (-1i64, -1i64),
        (0, -1),
        (1, -1),
        (-1, 0),
        (1, 0),
        (-1, 1),
        (0, 1),
        (1, 1),
    ];
    while let Some((x, y)) = queue.pop_front() {
        let (mut sum, mut n) = ([0f32; 4], 0f32);
        for (dx, dy) in n8 {
            let (nx, ny) = (x as i64 + dx, y as i64 + dy);
            if nx < 0 || ny < 0 || nx >= w as i64 || ny >= h as i64 {
                continue;
            }
            let (nx, ny) = (nx as u32, ny as u32);
            if inside(nx, ny) {
                if known[idx(nx, ny)] {
                    let p = px[idx(nx, ny)];
                    (0..4).for_each(|c| sum[c] += p[c]);
                    n += 1.0;
                } else if !queued[idx(nx, ny)] {
                    queued[idx(nx, ny)] = true;
                    queue.push_back((nx, ny));
                }
            } else {
                let p = img.get_pixel(nx, ny);
                (0..4).for_each(|c| sum[c] += p[c] as f32);
                n += 1.0;
            }
        }
        if n > 0.0 {
            px[idx(x, y)] = sum.map(|s| s / n);
            known[idx(x, y)] = true;
        } else {
            queue.push_back((x, y)); // shortcut: only happens for a pixel whose neighbours are all still unknown
        }
    }
    // Smooth the rings away: neighbours' mean, edges held by the real pixels outside.
    let get = |px: &Vec<[f32; 4]>, img: &RgbaImage, x: i64, y: i64| -> [f32; 4] {
        let (x, y) = (
            x.clamp(0, w as i64 - 1) as u32,
            y.clamp(0, h as i64 - 1) as u32,
        );
        if inside(x, y) {
            px[idx(x, y)]
        } else {
            img.get_pixel(x, y).0.map(|v| v as f32)
        }
    };
    for _ in 0..24 {
        let prev = px.clone();
        for y in by..by + bh {
            for x in bx..bx + bw {
                let (xi, yi) = (x as i64, y as i64);
                let s = [
                    get(&prev, &img, xi - 1, yi),
                    get(&prev, &img, xi + 1, yi),
                    get(&prev, &img, xi, yi - 1),
                    get(&prev, &img, xi, yi + 1),
                ];
                px[idx(x, y)] =
                    std::array::from_fn(|c| (s[0][c] + s[1][c] + s[2][c] + s[3][c]) / 4.0);
            }
        }
    }
    for y in by..by + bh {
        for x in bx..bx + bw {
            img.put_pixel(
                x,
                y,
                Rgba(px[idx(x, y)].map(|v| v.round().clamp(0.0, 255.0) as u8)),
            );
        }
    }
    Ok(img)
}

/// Solves the 8 unknowns of the homography that sends the unit square's corners to `q` (clockwise from top left).
fn square_to_quad(q: [[f64; 2]; 4]) -> Option<[f64; 8]> {
    let src = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]];
    let mut m = [[0f64; 9]; 8];
    for i in 0..4 {
        let ([u, v], [x, y]) = (src[i], q[i]);
        m[2 * i] = [u, v, 1.0, 0.0, 0.0, 0.0, -u * x, -v * x, x];
        m[2 * i + 1] = [0.0, 0.0, 0.0, u, v, 1.0, -u * y, -v * y, y];
    }
    for c in 0..8 {
        let p = (c..8).max_by(|&a, &b| m[a][c].abs().total_cmp(&m[b][c].abs()))?;
        if m[p][c].abs() < 1e-12 {
            return None;
        }
        m.swap(c, p);
        for r in 0..8 {
            if r != c {
                let f = m[r][c] / m[c][c];
                for k in c..9 {
                    m[r][k] -= f * m[c][k];
                }
            }
        }
    }
    Some(std::array::from_fn(|i| m[i][8] / m[i][i]))
}

/// Bilinear sample with straight alpha; outside the photo is transparent.
fn sample(img: &RgbaImage, x: f64, y: f64) -> Rgba<u8> {
    let (w, h) = (img.width() as f64, img.height() as f64);
    if x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5 {
        return Rgba([0, 0, 0, 0]);
    }
    let (x, y) = (x.clamp(0.0, w - 1.0), y.clamp(0.0, h - 1.0));
    let (x0, y0) = (x.floor() as u32, y.floor() as u32);
    let (x1, y1) = (
        (x0 + 1).min(img.width() - 1),
        (y0 + 1).min(img.height() - 1),
    );
    let (fx, fy) = (x - x0 as f64, y - y0 as f64);
    let (a, b, c, d) = (
        img.get_pixel(x0, y0),
        img.get_pixel(x1, y0),
        img.get_pixel(x0, y1),
        img.get_pixel(x1, y1),
    );
    Rgba(std::array::from_fn(|i| {
        let top = a[i] as f64 * (1.0 - fx) + b[i] as f64 * fx;
        let bot = c[i] as f64 * (1.0 - fx) + d[i] as f64 * fx;
        (top * (1.0 - fy) + bot * fy).round().clamp(0.0, 255.0) as u8
    }))
}

/// Pulls a tilted page, sign or screen (four corners, fractions, clockwise from top left) out to a flat rectangle.
pub(crate) fn perspective(img: &RgbaImage, corners: &[[f32; 2]; 4]) -> Result<RgbaImage, Error> {
    if !corners
        .iter()
        .flatten()
        .all(|v| v.is_finite() && (-0.5..=1.5).contains(v))
    {
        return Err(user("Each corner must be on or near the photo."));
    }
    let (iw, ih) = (img.width() as f64, img.height() as f64);
    let q: [[f64; 2]; 4] = corners.map(|[x, y]| [x as f64 * iw, y as f64 * ih]);
    let d = |a: [f64; 2], b: [f64; 2]| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt();
    let ow = d(q[0], q[1]).max(d(q[3], q[2])).round();
    let oh = d(q[0], q[3]).max(d(q[1], q[2])).round();
    if ow < 8.0 || oh < 8.0 {
        return Err(user("The corners are too close together."));
    }
    // Keep the result within the photo's own pixel count.
    let s = (iw * ih / (ow * oh)).sqrt().min(1.0);
    let (ow, oh) = ((ow * s).max(1.0) as u32, (oh * s).max(1.0) as u32);
    let hm = square_to_quad(q)
        .ok_or_else(|| user("Those corners don't make a four-sided shape. Move them apart."))?;
    Ok(RgbaImage::from_fn(ow, oh, |x, y| {
        let (u, v) = ((x as f64 + 0.5) / ow as f64, (y as f64 + 0.5) / oh as f64);
        let z = hm[6] * u + hm[7] * v + 1.0;
        sample(
            img,
            (hm[0] * u + hm[1] * v + hm[2]) / z - 0.5,
            (hm[3] * u + hm[4] * v + hm[5]) / z - 0.5,
        )
    }))
}

/// Blends the photo with itself shifted by half, so copies laid side by side meet without a seam.
pub(crate) fn seamless(img: RgbaImage) -> RgbaImage {
    let (w, h) = img.dimensions();
    let (hw, hh) = (w as f32 / 2.0, h as f32 / 2.0);
    RgbaImage::from_fn(w, h, |x, y| {
        let a = img.get_pixel(x, y);
        let b = img.get_pixel((x + w / 2) % w, (y + h / 2) % h);
        // 0 at the edges (take the shifted copy, which wraps cleanly), 1 in the middle (the original, no cross seam).
        let ex = ((x as f32 + 0.5).min(w as f32 - x as f32 - 0.5) / hw).clamp(0.0, 1.0);
        let ey = ((y as f32 + 0.5).min(h as f32 - y as f32 - 0.5) / hh).clamp(0.0, 1.0);
        let t = ex.min(ey);
        let t = t * t * (3.0 - 2.0 * t);
        Rgba(std::array::from_fn(|c| {
            (a[c] as f32 * t + b[c] as f32 * (1.0 - t)).round() as u8
        }))
    })
}

/// Four quarter-size copies on white: as made, red-blind, green-blind, blue-blind.
pub(crate) fn cvd_sheet(
    img: RgbaImage,
    sim: impl Fn(RgbaImage) -> [RgbaImage; 3],
) -> Result<RgbaImage, Error> {
    let (w, h) = img.dimensions();
    let gap = ((w.min(h) as f32) * 0.02).round().max(2.0) as u32;
    let (tw, th) = (
        ((w.saturating_sub(gap)) / 2).max(1),
        ((h.saturating_sub(gap)) / 2).max(1),
    );
    let small = resize_lanczos(&img, None, tw, th)?;
    let [p, d, t] = sim(small.clone());
    let mut sheet = RgbaImage::from_pixel(tw * 2 + gap, th * 2 + gap, Rgba([255, 255, 255, 255]));
    for (i, tile) in [small, p, d, t].iter().enumerate() {
        let (cx, cy) = ((i as u32 % 2) * (tw + gap), (i as u32 / 2) * (th + gap));
        imageops::overlay(&mut sheet, tile, cx as i64, cy as i64);
    }
    Ok(sheet)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn grad(w: u32, h: u32) -> RgbaImage {
        RgbaImage::from_fn(w, h, |x, y| {
            Rgba([(x * 255 / w) as u8, (y * 255 / h) as u8, 90, 255])
        })
    }

    #[test]
    fn inpaint_fills_from_surroundings() {
        let mut img = RgbaImage::from_pixel(100, 80, Rgba([40, 120, 200, 255]));
        for y in 30..40 {
            for x in 30..60 {
                img.put_pixel(x, y, Rgba([255, 255, 255, 255]));
            }
        }
        let b = boxpx(&img, 0.28, 0.35, 0.34, 0.18).unwrap();
        let out = inpaint(img, b).unwrap();
        let p = out.get_pixel(45, 35);
        assert!(
            (p[0] as i32 - 40).abs() <= 2 && (p[2] as i32 - 200).abs() <= 2,
            "{p:?}"
        );
    }

    #[test]
    fn perspective_identity_keeps_the_photo() {
        let img = grad(120, 90);
        let out = perspective(&img, &[[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]]).unwrap();
        assert_eq!(out.dimensions(), (120, 90));
        let (a, b) = (img.get_pixel(60, 45), out.get_pixel(60, 45));
        assert!(
            (0..3).all(|c| (a[c] as i32 - b[c] as i32).abs() <= 2),
            "{a:?} {b:?}"
        );
        assert!(perspective(&img, &[[0.5, 0.5]; 4]).is_err());
    }

    #[test]
    fn seamless_edges_meet() {
        let out = seamless(grad(64, 48));
        for y in 0..48 {
            let (l, r) = (out.get_pixel(0, y), out.get_pixel(63, y));
            assert!(
                (0..3).all(|c| (l[c] as i32 - r[c] as i32).abs() <= 12),
                "row {y}: {l:?} {r:?}"
            );
        }
    }

    #[test]
    fn box_paste_keeps_outside() {
        let img = grad(50, 50);
        let b = boxpx(&img, 0.2, 0.2, 0.2, 0.2).unwrap();
        let out = in_box(img.clone(), b, |s| {
            Ok(RgbaImage::from_pixel(
                s.width(),
                s.height(),
                Rgba([0, 0, 0, 255]),
            ))
        })
        .unwrap();
        assert_eq!(out.get_pixel(15, 15), &Rgba([0, 0, 0, 255]));
        assert_eq!(out.get_pixel(40, 40), img.get_pixel(40, 40));
    }
}
