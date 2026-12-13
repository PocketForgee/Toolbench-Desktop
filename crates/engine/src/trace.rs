//! Picture to SVG: the colours are reduced to a few, each colour's pixel edges are joined into closed outlines
//! (holes run the other way, so the nonzero fill keeps them open), then thinned and optionally smoothed.

use std::collections::HashMap;
use std::fmt::Write as _;

use crate::Error;
use crate::image::{decode, resize_lanczos};

type P = (i32, i32);

/// Douglas–Peucker on an open run of points.
fn simplify(pts: &[P], eps: f32, out: &mut Vec<P>) {
    let (a, b) = (pts[0], pts[pts.len() - 1]);
    let (dx, dy) = ((b.0 - a.0) as f32, (b.1 - a.1) as f32);
    let len = (dx * dx + dy * dy).sqrt().max(1e-6);
    let (mut far, mut at) = (0.0f32, 0);
    for (i, p) in pts.iter().enumerate().take(pts.len() - 1).skip(1) {
        let d = ((p.0 - a.0) as f32 * dy - (p.1 - a.1) as f32 * dx).abs() / len;
        if d > far {
            (far, at) = (d, i);
        }
    }
    if far > eps {
        simplify(&pts[..=at], eps, out);
        out.pop();
        simplify(&pts[at..], eps, out);
    } else {
        out.push(a);
        out.push(b);
    }
}

/// Every closed outline of the pixels where `inside` is true, clockwise round each region.
fn outlines(w: usize, h: usize, inside: impl Fn(usize, usize) -> bool) -> Vec<Vec<P>> {
    let at = |x: i32, y: i32| {
        x >= 0 && y >= 0 && (x as usize) < w && (y as usize) < h && inside(x as usize, y as usize)
    };
    let mut next: HashMap<P, Vec<P>> = HashMap::new();
    for y in 0..h as i32 {
        for x in 0..w as i32 {
            if !at(x, y) {
                continue;
            }
            for (open, a, b) in [
                (!at(x, y - 1), (x, y), (x + 1, y)),
                (!at(x + 1, y), (x + 1, y), (x + 1, y + 1)),
                (!at(x, y + 1), (x + 1, y + 1), (x, y + 1)),
                (!at(x - 1, y), (x, y + 1), (x, y)),
            ] {
                if open {
                    next.entry(a).or_default().push(b);
                }
            }
        }
    }
    let mut loops = Vec::new();
    while let Some(&start) = next.keys().next() {
        let mut lp = vec![start];
        let mut cur = start;
        while let Some(list) = next.get_mut(&cur) {
            let n = list.pop().unwrap();
            if list.is_empty() {
                next.remove(&cur);
            }
            if n == start {
                break;
            }
            lp.push(n);
            cur = n;
        }
        if lp.len() >= 4 {
            loops.push(lp);
        }
    }
    loops
}

fn path(lp: &[P], eps: f32, smooth: bool, d: &mut String) {
    let mut ring = lp.to_vec();
    ring.push(lp[0]);
    // A closed ring has no baseline, so split it at the point farthest from its start.
    let far = (0..ring.len())
        .max_by_key(|&i| (ring[i].0 - ring[0].0).pow(2) + (ring[i].1 - ring[0].1).pow(2))
        .unwrap_or(0)
        .max(1);
    let mut pts = Vec::new();
    simplify(&ring[..=far], eps, &mut pts);
    pts.pop();
    simplify(&ring[far..], eps, &mut pts);
    pts.dedup();
    if pts.len() > 1 && pts[0] == pts[pts.len() - 1] {
        pts.pop();
    }
    if pts.len() < 3 {
        return;
    }
    if smooth {
        let n = pts.len();
        let mid = |a: P, b: P| ((a.0 + b.0) as f32 / 2.0, (a.1 + b.1) as f32 / 2.0);
        let m0 = mid(pts[0], pts[1]);
        let _ = write!(d, "M{} {}", m0.0, m0.1);
        for i in 1..=n {
            let p = pts[i % n];
            let m = mid(p, pts[(i + 1) % n]);
            let _ = write!(d, "Q{} {} {} {}", p.0, p.1, m.0, m.1);
        }
    } else {
        let _ = write!(d, "M{} {}", pts[0].0, pts[0].1);
        for p in &pts[1..] {
            let _ = write!(d, "L{} {}", p.0, p.1);
        }
    }
    d.push('Z');
}

/// The picture as an SVG of `colors` flat colours, traced at most `detail` pixels on its longer side.
pub fn trace(bytes: &[u8], colors: usize, detail: u32, smooth: bool) -> Result<String, Error> {
    let src = decode(bytes)?.to_rgba8();
    let (ow, oh) = src.dimensions();
    let s = (detail.clamp(50, 1200) as f64 / ow.max(oh) as f64).min(1.0);
    let (w, h) = (
        ((ow as f64 * s).round() as u32).max(1),
        ((oh as f64 * s).round() as u32).max(1),
    );
    let img = resize_lanczos(&src, None, w, h)?;
    drop(src);
    let k = colors.clamp(2, 16);
    // Each pixel's colour index; transparent pixels belong to none.
    let (palette, idx): (Vec<[u8; 3]>, Vec<i16>) = if k == 2 {
        let l: Vec<u8> = img
            .pixels()
            .map(|p| ((p[0] as u32 * 299 + p[1] as u32 * 587 + p[2] as u32 * 114) / 1000) as u8)
            .collect();
        let t = otsu(&l);
        let idx = img
            .pixels()
            .zip(&l)
            .map(|(p, &v)| if p[3] < 128 { -1 } else { i16::from(v <= t) })
            .collect();
        (vec![[255, 255, 255], [0, 0, 0]], idx)
    } else {
        let nq = color_quant::NeuQuant::new(10, k, img.as_raw());
        let map = nq.color_map_rgb();
        let pal = map.chunks(3).map(|c| [c[0], c[1], c[2]]).collect();
        let idx = img
            .pixels()
            .map(|p| {
                if p[3] < 128 {
                    -1
                } else {
                    nq.index_of(&p.0) as i16
                }
            })
            .collect();
        (pal, idx)
    };
    let (wu, hu) = (w as usize, h as usize);
    let mut count = vec![0usize; palette.len()];
    idx.iter()
        .filter(|&&i| i >= 0)
        .for_each(|&i| count[i as usize] += 1);
    let opaque = idx.iter().all(|&i| i >= 0);
    let bg = (0..palette.len()).max_by_key(|&i| count[i]).unwrap_or(0);
    let hexc = |c: [u8; 3]| format!("#{:02x}{:02x}{:02x}", c[0], c[1], c[2]);
    let mut svg = format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{ow}\" height=\"{oh}\" viewBox=\"0 0 {w} {h}\">"
    );
    if opaque {
        let _ = write!(
            svg,
            "<rect width=\"{w}\" height=\"{h}\" fill=\"{}\"/>",
            hexc(palette[bg])
        );
    }
    // Largest areas first, so small details sit on top.
    let mut order: Vec<usize> = (0..palette.len())
        .filter(|&i| count[i] > 0 && !(opaque && i == bg))
        .collect();
    order.sort_by_key(|&i| std::cmp::Reverse(count[i]));
    for c in order {
        let mut d = String::new();
        for lp in outlines(wu, hu, |x, y| idx[y * wu + x] == c as i16) {
            path(&lp, 0.8, smooth, &mut d);
        }
        if !d.is_empty() {
            let _ = write!(svg, "<path fill=\"{}\" d=\"{d}\"/>", hexc(palette[c]));
        }
    }
    svg.push_str("</svg>");
    Ok(svg)
}

fn otsu(l: &[u8]) -> u8 {
    let mut hist = [0u64; 256];
    l.iter().for_each(|&v| hist[v as usize] += 1);
    let total = l.len() as f64;
    let sum: f64 = hist
        .iter()
        .enumerate()
        .map(|(i, &n)| i as f64 * n as f64)
        .sum();
    let (mut wb, mut sb, mut best, mut t) = (0.0, 0.0, 0.0, 127u8);
    for (i, &n) in hist.iter().enumerate() {
        wb += n as f64;
        if wb == 0.0 || wb == total {
            continue;
        }
        sb += i as f64 * n as f64;
        let (mb, mf) = (sb / wb, (sum - sb) / (total - wb));
        let between = wb * (total - wb) * (mb - mf).powi(2);
        if between > best {
            (best, t) = (between, i as u8);
        }
    }
    t
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};
    use std::io::Cursor;

    #[test]
    fn a_ring_traces_to_an_outline_with_a_hole() {
        // A black ring on white: one outer outline and one hole, running opposite ways.
        let ring = |x: usize, y: usize| {
            let d = ((x as f32 - 20.0).powi(2) + (y as f32 - 20.0).powi(2)).sqrt();
            (8.0..15.0).contains(&d)
        };
        let loops = outlines(40, 40, ring);
        assert_eq!(loops.len(), 2);
        let area = |l: &Vec<P>| {
            l.iter()
                .zip(l.iter().cycle().skip(1))
                .map(|(a, b)| (a.0 * b.1 - b.0 * a.1) as i64)
                .sum::<i64>()
        };
        assert!(area(&loops[0]).signum() != area(&loops[1]).signum());

        let img = RgbaImage::from_fn(40, 40, |x, y| {
            if ring(x as usize, y as usize) {
                Rgba([0, 0, 0, 255])
            } else {
                Rgba([255, 255, 255, 255])
            }
        });
        let mut png = Vec::new();
        img.write_to(&mut Cursor::new(&mut png), image::ImageFormat::Png)
            .unwrap();
        for smooth in [false, true] {
            let svg = trace(&png, 2, 400, smooth).unwrap();
            assert!(svg.starts_with("<svg") && svg.ends_with("</svg>"));
            assert!(
                svg.contains("fill=\"#ffffff\"") && svg.contains("fill=\"#000000\""),
                "{svg}"
            );
            assert_eq!(svg.matches('Z').count(), 2, "{svg}");
        }
        let colour = trace(&png, 4, 400, true).unwrap();
        assert!(colour.contains("<path"));
        assert!(trace(b"nope", 2, 400, false).is_err());
    }
}
