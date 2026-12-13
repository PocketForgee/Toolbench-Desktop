//! A small PDF writer: one photo per page, stored as JPEG (DCTDecode), so the file is about the size of the photos.

use image::RgbaImage;

use crate::Error;
use crate::image::{Format, encode_rgba};

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfOpts {
    /// "fit" (each page the photo's shape, A4 wide), "a4", "letter", "legal" or "a5".
    #[serde(default = "fit")]
    pub page: String,
    /// "auto" turns each page to match its photo.
    #[serde(default = "auto")]
    pub orient: String,
    #[serde(default)]
    pub margin_mm: f32,
    #[serde(default = "q85")]
    pub quality: u8,
    /// Longest side of a photo on its page, in pixels; 0 keeps them as they are.
    #[serde(default)]
    pub max_side: u32,
}

fn fit() -> String {
    "fit".into()
}
fn auto() -> String {
    "auto".into()
}
fn q85() -> u8 {
    85
}

const MM: f32 = 72.0 / 25.4;

fn page_size(name: &str) -> Option<(f32, f32)> {
    Some(match name {
        "a4" => (595.28, 841.89),
        "letter" => (612.0, 792.0),
        "legal" => (612.0, 1008.0),
        "a5" => (419.53, 595.28),
        _ => return None,
    })
}

/// One page per picture, in order. `load(i)` gives picture i; each is encoded and dropped before the next.
// shortcut: JPEG inputs are re-encoded too (simple, orientation-safe); embed them as they are if speed matters.
pub fn images_pdf(
    n: usize,
    mut load: impl FnMut(usize) -> Result<RgbaImage, Error>,
    o: &PdfOpts,
) -> Result<Vec<u8>, Error> {
    if n == 0 {
        return Err(Error::User("Pick at least one photo.".into()));
    }
    let mut out: Vec<u8> = b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n".to_vec();
    let mut offsets: Vec<usize> = Vec::new();
    // 1 catalog, 2 page tree, then page, contents and image for each photo.
    let kids: Vec<String> = (0..n).map(|i| format!("{} 0 R", 3 + 3 * i)).collect();
    let mut obj = |out: &mut Vec<u8>, body: &[u8]| {
        offsets.push(out.len());
        out.extend_from_slice(format!("{} 0 obj\n", offsets.len()).as_bytes());
        out.extend_from_slice(body);
        out.extend_from_slice(b"\nendobj\n");
    };
    obj(&mut out, b"<< /Type /Catalog /Pages 2 0 R >>");
    obj(
        &mut out,
        format!("<< /Type /Pages /Count {n} /Kids [{}] >>", kids.join(" ")).as_bytes(),
    );
    let margin = o.margin_mm.clamp(0.0, 50.0) * MM;
    for i in 0..n {
        let img = load(i)?;
        let img = if o.max_side > 0 && img.width().max(img.height()) > o.max_side {
            let s = o.max_side as f64 / img.width().max(img.height()) as f64;
            let (w, h) = (
                ((img.width() as f64 * s).round() as u32).max(1),
                ((img.height() as f64 * s).round() as u32).max(1),
            );
            crate::image::resize_lanczos(&img, None, w, h)?
        } else {
            img
        };
        let (iw, ih) = (img.width() as f32, img.height() as f32);
        let jpeg = encode_rgba(&img, Format::Jpg, o.quality.clamp(30, 100), "#ffffff")?;
        let (mut pw, mut ph) = match page_size(&o.page) {
            Some(s) => s,
            None => (595.28, 595.28 * ih / iw),
        };
        let landscape = match o.orient.as_str() {
            "landscape" => true,
            "portrait" => false,
            _ => iw > ih,
        };
        if page_size(&o.page).is_some() && landscape != (pw > ph) {
            std::mem::swap(&mut pw, &mut ph);
        }
        if page_size(&o.page).is_none() {
            // The photo's own shape, plus the margins.
            pw += 2.0 * margin;
            ph += 2.0 * margin;
        }
        let (bw, bh) = ((pw - 2.0 * margin).max(1.0), (ph - 2.0 * margin).max(1.0));
        let s = (bw / iw).min(bh / ih);
        let (dw, dh) = (iw * s, ih * s);
        let (x, y) = ((pw - dw) / 2.0, (ph - dh) / 2.0);
        let page = 3 + 3 * i;
        obj(
            &mut out,
            format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {pw:.2} {ph:.2}] /Resources << /XObject << /Im0 {} 0 R >> >> /Contents {} 0 R >>",
                page + 2,
                page + 1
            )
            .as_bytes(),
        );
        let content = format!("q {dw:.3} 0 0 {dh:.3} {x:.3} {y:.3} cm /Im0 Do Q");
        obj(
            &mut out,
            format!(
                "<< /Length {} >>\nstream\n{content}\nendstream",
                content.len()
            )
            .as_bytes(),
        );
        let mut body = format!(
            "<< /Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
            img.width(),
            img.height(),
            jpeg.len()
        )
        .into_bytes();
        body.extend_from_slice(&jpeg);
        body.extend_from_slice(b"\nendstream");
        obj(&mut out, &body);
    }
    let xref = out.len();
    out.extend_from_slice(
        format!("xref\n0 {}\n0000000000 65535 f \n", offsets.len() + 1).as_bytes(),
    );
    for o in &offsets {
        out.extend_from_slice(format!("{o:010} 00000 n \n").as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n",
            offsets.len() + 1
        )
        .as_bytes(),
    );
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    #[test]
    fn pages_and_offsets_are_right() {
        let a = RgbaImage::from_pixel(400, 300, Rgba([200, 30, 30, 255]));
        let b = RgbaImage::from_pixel(300, 400, Rgba([30, 30, 200, 128]));
        let o = PdfOpts {
            page: "a4".into(),
            orient: "auto".into(),
            margin_mm: 10.0,
            quality: 80,
            max_side: 0,
        };
        let pics = [a.clone(), b];
        let pdf = images_pdf(2, |i| Ok(pics[i].clone()), &o).unwrap();
        let s = String::from_utf8_lossy(&pdf);
        assert!(s.starts_with("%PDF-1.4"));
        assert!(s.contains("/Count 2"));
        // The wide photo gets a landscape page, the tall one portrait.
        assert!(s.contains("/MediaBox [0 0 841.89 595.28]"));
        assert!(s.contains("/MediaBox [0 0 595.28 841.89]"));
        // Every xref offset points at its object.
        let x = s.rfind("startxref\n").unwrap();
        let start: usize = s[x + 10..].lines().next().unwrap().parse().unwrap();
        assert!(pdf[start..].starts_with(b"xref"));
        let table = String::from_utf8_lossy(&pdf[start..]).to_string();
        for (k, line) in table.lines().skip(3).take(8).enumerate() {
            let off: usize = line[..10].parse().unwrap();
            assert!(
                pdf[off..].starts_with(format!("{} 0 obj", k + 1).as_bytes()),
                "object {}",
                k + 1
            );
        }
        let fit = images_pdf(
            1,
            |_| Ok(a.clone()),
            &PdfOpts {
                page: "fit".into(),
                max_side: 100,
                ..o
            },
        )
        .unwrap();
        let f = String::from_utf8_lossy(&fit);
        assert!(f.contains("/Width 100 /Height 75"));
        assert!(
            images_pdf(
                0,
                |_| unreachable!(),
                &PdfOpts {
                    page: "a4".into(),
                    orient: "auto".into(),
                    margin_mm: 0.0,
                    quality: 80,
                    max_side: 0
                }
            )
            .is_err()
        );
    }
}
