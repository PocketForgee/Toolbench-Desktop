//! Text hidden in the lowest bit of each red, green and blue value of a PNG.
//! Layout: "UTK" + 4-byte big-endian length + the message bytes, bits most significant first.

use crate::Error;
use crate::image::decode;

const MAGIC: &[u8; 3] = b"UTK";

/// How many message bytes fit in a w × h picture.
pub fn capacity(w: u32, h: u32) -> usize {
    ((w as usize * h as usize * 3) / 8).saturating_sub(MAGIC.len() + 4)
}

pub fn hide(bytes: &[u8], message: &[u8]) -> Result<Vec<u8>, Error> {
    let mut img = decode(bytes)?.to_rgba8();
    let cap = capacity(img.width(), img.height());
    if message.len() > cap {
        return Err(Error::User(format!(
            "The message is {} bytes; this picture holds {cap}. Use a bigger picture or a shorter message.",
            message.len()
        )));
    }
    let mut payload = MAGIC.to_vec();
    payload.extend_from_slice(&(message.len() as u32).to_be_bytes());
    payload.extend_from_slice(message);
    let mut bits = payload
        .iter()
        .flat_map(|b| (0..8).rev().map(move |i| (b >> i) & 1));
    'outer: for p in img.pixels_mut() {
        for c in 0..3 {
            match bits.next() {
                Some(bit) => p[c] = (p[c] & !1) | bit,
                None => break 'outer,
            }
        }
    }
    let raw = oxipng::RawImage::new(
        img.width(),
        img.height(),
        oxipng::ColorType::RGBA,
        oxipng::BitDepth::Eight,
        img.into_raw(),
    )
    .map_err(|e| Error::Engine(e.to_string()))?;
    raw.create_optimized_png(&oxipng::Options::from_preset(2))
        .map_err(|e| Error::Engine(e.to_string()))
}

pub fn reveal(bytes: &[u8]) -> Result<Vec<u8>, Error> {
    let img = decode(bytes)?.to_rgba8();
    let mut bits = img.pixels().flat_map(|p| [p[0] & 1, p[1] & 1, p[2] & 1]);
    let mut byte =
        || -> Option<u8> { (0..8).try_fold(0u8, |acc, _| bits.next().map(|b| (acc << 1) | b)) };
    let none = || {
        Error::User("No hidden message found. It may have been made by another app, or the picture was re-saved (WhatsApp and most apps re-compress photos).".into())
    };
    let head: Vec<u8> = (0..7)
        .map(|_| byte())
        .collect::<Option<_>>()
        .ok_or_else(none)?;
    if &head[..3] != MAGIC {
        return Err(none());
    }
    let len = u32::from_be_bytes([head[3], head[4], head[5], head[6]]) as usize;
    if len > capacity(img.width(), img.height()) {
        return Err(none());
    }
    (0..len)
        .map(|_| byte())
        .collect::<Option<Vec<u8>>>()
        .ok_or_else(none)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgb, RgbImage};
    use std::io::Cursor;

    fn png(w: u32, h: u32) -> Vec<u8> {
        let mut c = Cursor::new(Vec::new());
        RgbImage::from_fn(w, h, |x, y| {
            Rgb([(x * 7) as u8, (y * 5) as u8, ((x + y) * 3) as u8])
        })
        .write_to(&mut c, ImageFormat::Png)
        .unwrap();
        c.into_inner()
    }

    #[test]
    fn round_trip_and_capacity() {
        let src = png(40, 30);
        let msg = "Meet at 7 · नमस्ते 🙂".as_bytes();
        let out = hide(&src, msg).unwrap();
        assert_eq!(reveal(&out).unwrap(), msg);
        // Pixels move by at most one step.
        let (a, b) = (
            image::load_from_memory(&src).unwrap().to_rgb8(),
            image::load_from_memory(&out).unwrap().to_rgb8(),
        );
        assert!(
            a.pixels()
                .zip(b.pixels())
                .all(|(p, q)| (0..3).all(|c| p[c].abs_diff(q[c]) <= 1))
        );
        let cap = capacity(40, 30);
        assert!(hide(&src, &vec![b'x'; cap]).is_ok());
        assert!(matches!(
            hide(&src, &vec![b'x'; cap + 1]),
            Err(Error::User(_))
        ));
    }

    #[test]
    fn a_plain_picture_has_nothing() {
        assert!(matches!(reveal(&png(10, 10)), Err(Error::User(_))));
        assert!(matches!(reveal(&png(1, 1)), Err(Error::User(_))));
    }
}
