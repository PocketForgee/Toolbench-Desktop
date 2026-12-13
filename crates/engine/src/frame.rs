//! Mockup frames around a screenshot: a browser window, a macOS or Windows window, a phone, a laptop. Every shape
//! is drawn from its distance field, so edges are smooth at any size.

use std::io::Cursor;

use base64::Engine as _;
use image::{Rgba, RgbaImage, imageops};

use crate::Error;
use crate::image::resize_lanczos;

/// Coverage (0–1) of a pixel centre by a rounded box.
fn rrect_cov(px: f32, py: f32, (x, y, w, h): (f32, f32, f32, f32), r: f32) -> f32 {
    let r = r.min(w / 2.0).min(h / 2.0).max(0.0);
    let qx = (px - (x + w / 2.0)).abs() - (w / 2.0 - r);
    let qy = (py - (y + h / 2.0)).abs() - (h / 2.0 - r);
    let d = (qx.max(0.0).powi(2) + qy.max(0.0).powi(2)).sqrt() + qx.max(qy).min(0.0) - r;
    (0.5 - d).clamp(0.0, 1.0)
}

fn blend(img: &mut RgbaImage, x: u32, y: u32, c: [u8; 4], cov: f32) {
    let a = c[3] as f32 / 255.0 * cov;
    if a <= 0.0 {
        return;
    }
    let p = img.get_pixel_mut(x, y);
    let da = p[3] as f32 / 255.0;
    let oa = a + da * (1.0 - a);
    for k in 0..3 {
        let v = (c[k] as f32 * a + p[k] as f32 * da * (1.0 - a)) / oa.max(1e-6);
        p[k] = v.round().clamp(0.0, 255.0) as u8;
    }
    p[3] = (oa * 255.0).round() as u8;
}

fn span(lo: f32, hi: f32, max: u32) -> std::ops::Range<u32> {
    (lo.floor().max(0.0) as u32).min(max)..(hi.ceil().max(0.0) as u32).min(max)
}

fn rrect(img: &mut RgbaImage, b: (f32, f32, f32, f32), r: f32, c: [u8; 4]) {
    let (iw, ih) = img.dimensions();
    for y in span(b.1 - 1.0, b.1 + b.3 + 1.0, ih) {
        for x in span(b.0 - 1.0, b.0 + b.2 + 1.0, iw) {
            let cov = rrect_cov(x as f32 + 0.5, y as f32 + 0.5, b, r);
            blend(img, x, y, c, cov);
        }
    }
}

fn circle(img: &mut RgbaImage, cx: f32, cy: f32, r: f32, c: [u8; 4]) {
    rrect(img, (cx - r, cy - r, 2.0 * r, 2.0 * r), r, c);
}

/// A straight stroke with round ends.
fn line(img: &mut RgbaImage, (ax, ay): (f32, f32), (bx, by): (f32, f32), t: f32, c: [u8; 4]) {
    let (iw, ih) = img.dimensions();
    let (dx, dy) = (bx - ax, by - ay);
    let len2 = (dx * dx + dy * dy).max(1e-6);
    for y in span(ay.min(by) - t, ay.max(by) + t, ih) {
        for x in span(ax.min(bx) - t, ax.max(bx) + t, iw) {
            let (px, py) = (x as f32 + 0.5, y as f32 + 0.5);
            let k = (((px - ax) * dx + (py - ay) * dy) / len2).clamp(0.0, 1.0);
            let d = ((px - ax - k * dx).powi(2) + (py - ay - k * dy).powi(2)).sqrt() - t / 2.0;
            blend(img, x, y, c, (0.5 - d).clamp(0.0, 1.0));
        }
    }
}

/// The screenshot with its corners cut round.
fn clip_round(mut img: RgbaImage, r: f32) -> RgbaImage {
    let (w, h) = (img.width() as f32, img.height() as f32);
    for (x, y, p) in img.enumerate_pixels_mut() {
        let cov = rrect_cov(x as f32 + 0.5, y as f32 + 0.5, (0.0, 0.0, w, h), r);
        p[3] = (p[3] as f32 * cov).round() as u8;
    }
    img
}

/// A soft shadow of a rounded box, blurred at a quarter size so big pictures stay quick.
fn shadow(canvas: &mut RgbaImage, b: (f32, f32, f32, f32), r: f32, soft: f32) -> Result<(), Error> {
    let (w, h) = canvas.dimensions();
    let q = 4.0;
    let (sw, sh) = (
        ((w as f32) / q).ceil() as u32,
        ((h as f32) / q).ceil() as u32,
    );
    let mut s = RgbaImage::new(sw.max(1), sh.max(1));
    rrect(
        &mut s,
        (b.0 / q, (b.1 + soft * 0.35) / q, b.2 / q, b.3 / q),
        r / q,
        [0, 0, 0, 90],
    );
    let s = imageops::blur(&s, (soft / q / 2.0).max(0.5));
    let s = resize_lanczos(&s, None, w, h)?;
    imageops::overlay(canvas, &s, 0, 0);
    Ok(())
}

fn hex(c: &str) -> Option<[u8; 4]> {
    let t = c.trim().trim_start_matches('#');
    if t.len() != 6 {
        return None;
    }
    let v = u32::from_str_radix(t, 16).ok()?;
    Some([(v >> 16) as u8, (v >> 8) as u8, v as u8, 255])
}

pub struct FrameOpts<'a> {
    pub kind: &'a str,
    pub dark: bool,
    /// Backdrop colour; empty or "none" leaves it transparent.
    pub bg: &'a str,
    /// Room around the device, in percent of its longer side.
    pub pad: f32,
    pub shadow: bool,
    /// The address or window title, a PNG (base64) drawn by the app.
    pub label: &'a str,
    /// Widen or heighten the backdrop to this width/height (16:9 for slides); 0 keeps it snug.
    pub ratio: f32,
}

fn label_png(b64: &str, height: u32) -> Result<Option<RgbaImage>, Error> {
    if b64.is_empty() {
        return Ok(None);
    }
    let raw = base64::engine::general_purpose::STANDARD
        .decode(b64.trim_start_matches("data:image/png;base64,"))
        .map_err(|_| Error::User("The title picture is damaged.".into()))?;
    let l = image::ImageReader::with_format(Cursor::new(raw), image::ImageFormat::Png)
        .decode()
        .map_err(|_| Error::User("The title picture is damaged.".into()))?
        .to_rgba8();
    if l.width() == 0 || l.height() == 0 {
        return Ok(None);
    }
    let w = (l.width() as f64 * height as f64 / l.height() as f64).round() as u32;
    Ok(Some(resize_lanczos(&l, None, w.max(1), height.max(1))?))
}

/// Puts the screenshot in its frame on a backdrop.
pub fn frame(shot: RgbaImage, o: &FrameOpts) -> Result<RgbaImage, Error> {
    let (w, h) = (shot.width() as f32, shot.height() as f32);
    let dark = o.dark;
    // The device: its size, where the screenshot sits in it, and how to draw it.
    let (dw, dh, sx, sy, shot_r, body_r) = match o.kind {
        "browser" | "mac" | "windows" => {
            let bar = match o.kind {
                "browser" => (w * 0.05).max(24.0),
                _ => (w * 0.038).max(22.0),
            };
            let r = if o.kind == "windows" {
                bar * 0.12
            } else {
                bar * 0.32
            };
            (w, h + bar, 0.0, bar, r, r)
        }
        "plain" => {
            let r = w.min(h) * 0.025;
            (w, h, 0.0, 0.0, r, r)
        }
        "phone" => {
            let e = w * 0.045;
            (w + 2.0 * e, h + 2.0 * e, e, e, w * 0.11, w * 0.11 + e)
        }
        "laptop" => {
            let e = w * 0.03;
            // The screen with its bezel; the base is drawn under it, wider.
            (w * 1.16, h + e * 2.5 + w * 0.04, 0.0, e, 0.0, e * 0.8)
        }
        _ => return Err(Error::User("Pick a frame.".into())),
    };
    let pad = (dw.max(dh) * o.pad.clamp(0.0, 30.0) / 100.0).round();
    let (mut cwf, mut chf) = (dw + 2.0 * pad, dh + 2.0 * pad);
    if o.ratio > 0.05 && o.ratio < 20.0 {
        if cwf / chf < o.ratio {
            cwf = chf * o.ratio;
        } else {
            chf = cwf / o.ratio;
        }
    }
    let (cw, ch) = (cwf.ceil() as u32, chf.ceil() as u32);
    if cw as u64 * ch as u64 > 80_000_000 {
        return Err(Error::User(
            "The framed picture would be too large. Shrink the screenshot first.".into(),
        ));
    }
    // "#aaaaaa,#bbbbbb" is a diagonal gradient; one colour is flat; anything else is transparent.
    let mut c = match o.bg.split_once(',').map(|(a, b)| (hex(a), hex(b))) {
        Some((Some(a), Some(b))) => RgbaImage::from_fn(cw, ch, |x, y| {
            let t = (x as f32 / cw as f32 + y as f32 / ch as f32) / 2.0;
            Rgba(std::array::from_fn(|k| {
                (a[k] as f32 + (b[k] as f32 - a[k] as f32) * t).round() as u8
            }))
        }),
        _ => match hex(o.bg) {
            Some(bg) => RgbaImage::from_pixel(cw, ch, Rgba(bg)),
            None => RgbaImage::new(cw, ch),
        },
    };
    let (ox, oy) = (((cwf - dw) / 2.0).round(), ((chf - dh) / 2.0).round());
    let body = (ox, oy, dw, dh);
    let ink: [u8; 4] = if dark {
        [43, 42, 51, 255]
    } else {
        [236, 235, 233, 255]
    };
    let soft = pad.max(dw * 0.03);
    match o.kind {
        "browser" | "mac" | "windows" => {
            let bar = sy;
            if o.shadow {
                shadow(&mut c, body, body_r, soft)?;
            }
            rrect(&mut c, body, body_r, ink);
            let cy = oy + bar / 2.0;
            let mut text_x = ox + bar * 0.5;
            if o.kind != "windows" {
                let dot = bar * 0.13;
                for (k, col) in [[255, 95, 87, 255], [254, 188, 46, 255], [40, 200, 64, 255]]
                    .iter()
                    .enumerate()
                {
                    circle(
                        &mut c,
                        ox + bar * 0.55 + k as f32 * dot * 3.2,
                        cy,
                        dot,
                        *col,
                    );
                }
                text_x = ox + bar * 0.55 + 3.0 * dot * 3.2 + bar * 0.3;
            }
            let fg: [u8; 4] = if dark {
                [205, 203, 214, 255]
            } else {
                [70, 68, 80, 255]
            };
            if o.kind == "windows" {
                // Minimise, maximise, close, right to left.
                let g = bar * 0.16;
                let t = (bar * 0.045).max(1.0);
                let step = bar * 1.15;
                let x0 = ox + dw - step * 0.5;
                line(&mut c, (x0 - g, cy - g), (x0 + g, cy + g), t, fg);
                line(&mut c, (x0 - g, cy + g), (x0 + g, cy - g), t, fg);
                let x1 = x0 - step;
                for (a, b) in [
                    ((x1 - g, cy - g), (x1 + g, cy - g)),
                    ((x1 + g, cy - g), (x1 + g, cy + g)),
                    ((x1 + g, cy + g), (x1 - g, cy + g)),
                    ((x1 - g, cy + g), (x1 - g, cy - g)),
                ] {
                    line(&mut c, a, b, t, fg);
                }
                let x2 = x1 - step;
                line(&mut c, (x2 - g, cy), (x2 + g, cy), t, fg);
            }
            let pill_h = bar * 0.58;
            if o.kind == "browser" {
                let pill = (
                    text_x,
                    cy - pill_h / 2.0,
                    ox + dw - bar * 0.5 - text_x,
                    pill_h,
                );
                let pc: [u8; 4] = if dark {
                    [28, 27, 34, 255]
                } else {
                    [255, 255, 255, 255]
                };
                rrect(&mut c, pill, pill_h / 2.0, pc);
                if let Some(l) = label_png(o.label, (pill_h * 0.55).round() as u32)? {
                    let room = (pill.2 - pill_h) as i64;
                    let l = if l.width() as i64 > room && room > 0 {
                        imageops::crop_imm(&l, 0, 0, room as u32, l.height()).to_image()
                    } else {
                        l
                    };
                    let y = (cy - l.height() as f32 / 2.0).round() as i64;
                    imageops::overlay(&mut c, &l, (pill.0 + pill_h * 0.5).round() as i64, y);
                }
            } else if let Some(l) = label_png(o.label, (bar * 0.42).round() as u32)? {
                let x = (ox + dw / 2.0 - l.width() as f32 / 2.0).max(text_x).round() as i64;
                let y = (cy - l.height() as f32 / 2.0).round() as i64;
                imageops::overlay(&mut c, &l, x, y);
            }
            // The page under the bar, with the window's lower corners.
            let mut s = shot;
            let r = body_r;
            let (sw, sh) = (s.width() as f32, s.height() as f32);
            for (x, y, p) in s.enumerate_pixels_mut() {
                let cov = rrect_cov(
                    x as f32 + 0.5,
                    y as f32 + 0.5 + r,
                    (0.0, 0.0, sw, sh + r),
                    r,
                );
                p[3] = (p[3] as f32 * cov).round() as u8;
            }
            imageops::overlay(&mut c, &s, ox.round() as i64, (oy + bar).round() as i64);
        }
        "plain" => {
            if o.shadow {
                shadow(&mut c, body, body_r, soft)?;
            }
            let s = clip_round(shot, shot_r);
            imageops::overlay(&mut c, &s, ox.round() as i64, oy.round() as i64);
        }
        "phone" => {
            if o.shadow {
                shadow(&mut c, body, body_r, soft)?;
            }
            let frame_c: [u8; 4] = if dark {
                [29, 29, 31, 255]
            } else {
                [214, 214, 219, 255]
            };
            // Side buttons, then the body over them.
            let bw = w * 0.012;
            rrect(
                &mut c,
                (ox - bw, oy + dh * 0.2, bw * 2.0, dh * 0.07),
                bw,
                frame_c,
            );
            rrect(
                &mut c,
                (ox - bw, oy + dh * 0.3, bw * 2.0, dh * 0.07),
                bw,
                frame_c,
            );
            rrect(
                &mut c,
                (ox + dw - bw, oy + dh * 0.25, bw * 2.0, dh * 0.11),
                bw,
                frame_c,
            );
            rrect(&mut c, body, body_r, frame_c);
            rrect(
                &mut c,
                (ox + sx * 0.4, oy + sy * 0.4, dw - sx * 0.8, dh - sy * 0.8),
                body_r - sx * 0.4,
                [10, 10, 12, 255],
            );
            let s = clip_round(shot, shot_r);
            imageops::overlay(
                &mut c,
                &s,
                (ox + sx).round() as i64,
                (oy + sy).round() as i64,
            );
            // The camera island.
            let iw = w * 0.3;
            let ih = w * 0.085;
            rrect(
                &mut c,
                (ox + dw / 2.0 - iw / 2.0, oy + sy + w * 0.03, iw, ih),
                ih / 2.0,
                [0, 0, 0, 255],
            );
        }
        _ => {
            // Laptop: a bezel round the screen, and the base below it.
            let e = sy;
            let scr = (ox + (dw - w) / 2.0 - e, oy, w + 2.0 * e, h + 2.5 * e);
            let base_h = w * 0.04;
            let base = (ox, oy + scr.3 - base_h * 0.15, dw, base_h);
            if o.shadow {
                shadow(
                    &mut c,
                    (base.0, scr.1, base.2, scr.3 + base_h),
                    body_r,
                    soft,
                )?;
            }
            rrect(&mut c, scr, body_r, [29, 29, 31, 255]);
            let s = clip_round(shot, e * 0.15);
            imageops::overlay(
                &mut c,
                &s,
                (scr.0 + e).round() as i64,
                (scr.1 + e).round() as i64,
            );
            circle(
                &mut c,
                scr.0 + scr.2 / 2.0,
                scr.1 + e / 2.0,
                e * 0.13,
                [60, 60, 66, 255],
            );
            let metal: [u8; 4] = if dark {
                [70, 70, 76, 255]
            } else {
                [201, 201, 206, 255]
            };
            rrect(&mut c, base, base_h / 2.0, metal);
            rrect(
                &mut c,
                (base.0, base.1, base.2, base_h * 0.45),
                base_h * 0.2,
                metal,
            );
            let notch = w * 0.14;
            rrect(
                &mut c,
                (ox + dw / 2.0 - notch / 2.0, base.1, notch, base_h * 0.32),
                base_h * 0.16,
                [150, 150, 156, 255],
            );
        }
    }
    Ok(c)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_frame_holds_the_screenshot_inside_it() {
        let shot = RgbaImage::from_pixel(300, 200, Rgba([0, 120, 255, 255]));
        for kind in ["browser", "mac", "windows", "phone", "laptop", "plain"] {
            for dark in [false, true] {
                let o = FrameOpts {
                    kind,
                    dark,
                    bg: "#f7f2e8",
                    pad: 8.0,
                    shadow: true,
                    label: "",
                    ratio: 0.0,
                };
                let f = frame(shot.clone(), &o).unwrap();
                assert!(f.width() > 300 && f.height() > 200, "{kind}");
                // The middle of the screenshot shows through, and the corner is the backdrop.
                let (cx, cy) = (f.width() / 2, f.height() / 2);
                let blue = (cy.saturating_sub(20)..cy + 20)
                    .any(|y| f.get_pixel(cx, y).0 == [0, 120, 255, 255]);
                assert!(blue, "{kind} dark={dark}");
                assert_eq!(f.get_pixel(0, 0).0, [247, 242, 232, 255], "{kind}");
            }
        }
        let clear = frame(
            shot.clone(),
            &FrameOpts {
                kind: "phone",
                dark: true,
                bg: "none",
                pad: 5.0,
                shadow: false,
                label: "",
                ratio: 0.0,
            },
        )
        .unwrap();
        assert_eq!(clear.get_pixel(0, 0)[3], 0);
        let wide = frame(
            shot.clone(),
            &FrameOpts {
                kind: "plain",
                dark: false,
                bg: "#000000,#ffffff",
                pad: 5.0,
                shadow: false,
                label: "",
                ratio: 16.0 / 9.0,
            },
        )
        .unwrap();
        assert!((wide.width() as f32 / wide.height() as f32 - 16.0 / 9.0).abs() < 0.01);
        assert!(
            wide.get_pixel(0, 0)[0] < 10
                && wide.get_pixel(wide.width() - 1, wide.height() - 1)[0] > 245
        );
        assert!(
            frame(
                shot,
                &FrameOpts {
                    kind: "tv",
                    dark: false,
                    bg: "",
                    pad: 0.0,
                    shadow: false,
                    label: "",
                    ratio: 0.0
                }
            )
            .is_err()
        );
    }

    #[test]
    fn rounded_box_edges_are_smooth() {
        let mut c = RgbaImage::new(40, 40);
        rrect(&mut c, (5.0, 5.0, 30.0, 30.0), 10.0, [255, 0, 0, 255]);
        assert_eq!(c.get_pixel(20, 20)[3], 255);
        assert_eq!(c.get_pixel(5, 5)[3], 0, "the corner is cut");
        assert!(
            c.pixels().any(|p| p[3] > 0 && p[3] < 255),
            "the edge is antialiased"
        );
    }
}
