//! Golden image fixtures (fixtures/images, made by tools/make-image-fixtures.py): every output is re-decoded, its
//! size is exact and its magic bytes are right; lossless-intent steps keep SSIM >= 0.95; bad files fail cleanly.
use engine::Error;
use engine::image::decode;
use engine::ops::{Pipeline, run};
use image::RgbaImage;
use std::path::PathBuf;

fn dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/images")
}

fn read(name: &str) -> Vec<u8> {
    std::fs::read(dir().join(name)).unwrap_or_else(|e| panic!("{name}: {e}"))
}

fn pipe(ops: serde_json::Value, format: &str) -> Pipeline {
    serde_json::from_value(serde_json::json!({ "ops": ops, "format": format, "quality": 92 }))
        .unwrap()
}

fn magic_ok(b: &[u8], format: &str) -> bool {
    match format {
        "png" => b.starts_with(b"\x89PNG\r\n\x1a\n"),
        "jpg" => b.starts_with(&[0xFF, 0xD8, 0xFF]),
        "webp" => b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP",
        "bmp" => b.starts_with(b"BM"),
        "gif" => b.starts_with(b"GIF8"),
        "tiff" => b.starts_with(b"II*\0") || b.starts_with(b"MM\0*"),
        _ => false,
    }
}

/// Mean SSIM over 8x8 windows of luma (the standard constants, 8-bit range).
fn ssim(a: &RgbaImage, b: &RgbaImage) -> f64 {
    assert_eq!(a.dimensions(), b.dimensions());
    let l = |p: &image::Rgba<u8>| 0.299 * p[0] as f64 + 0.587 * p[1] as f64 + 0.114 * p[2] as f64;
    let (c1, c2) = ((0.01f64 * 255.0).powi(2), (0.03f64 * 255.0).powi(2));
    let (w, h) = a.dimensions();
    let (mut sum, mut n) = (0.0, 0);
    for y0 in (0..h.saturating_sub(7).max(1)).step_by(4) {
        for x0 in (0..w.saturating_sub(7).max(1)).step_by(4) {
            let (mut sa, mut sb, mut saa, mut sbb, mut sab, mut k) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
            for y in y0..(y0 + 8).min(h) {
                for x in x0..(x0 + 8).min(w) {
                    let (p, q) = (l(a.get_pixel(x, y)), l(b.get_pixel(x, y)));
                    sa += p;
                    sb += q;
                    saa += p * p;
                    sbb += q * q;
                    sab += p * q;
                    k += 1.0;
                }
            }
            let (ma, mb) = (sa / k, sb / k);
            let (va, vb, cov) = (saa / k - ma * ma, sbb / k - mb * mb, sab / k - ma * mb);
            sum += ((2.0 * ma * mb + c1) * (2.0 * cov + c2))
                / ((ma * ma + mb * mb + c1) * (va + vb + c2));
            n += 1;
        }
    }
    sum / n as f64
}

const GOOD: [&str; 16] = [
    "1x1.png",
    "truncated.jpg",
    "strip-16384x8.png",
    "cmyk.jpg",
    "progressive.jpg",
    "gray16.png",
    "alpha.png",
    "animated.gif",
    "orient-1.jpg",
    "orient-2.jpg",
    "orient-3.jpg",
    "orient-4.jpg",
    "orient-5.jpg",
    "orient-6.jpg",
    "orient-7.jpg",
    "orient-8.jpg",
];

#[test]
fn every_good_fixture_converts_to_every_format_and_decodes_back_at_its_size() {
    for name in GOOD {
        let bytes = read(name);
        let src = decode(&bytes).unwrap_or_else(|e| panic!("{name}: {e:?}"));
        for format in ["png", "jpg", "webp", "bmp", "gif", "tiff"] {
            if format == "webp" && src.width().max(src.height()) > 16_383 {
                // Past WebP's limit: a clear message, never a crash.
                assert!(matches!(
                    run(&bytes, &pipe(serde_json::json!([]), format)),
                    Err(Error::User(_))
                ));
                continue;
            }
            let out = run(&bytes, &pipe(serde_json::json!([]), format))
                .unwrap_or_else(|e| panic!("{name} to {format}: {e:?}"));
            assert!(
                magic_ok(&out.bytes, format),
                "{name} to {format}: wrong magic bytes"
            );
            let back = decode(&out.bytes)
                .unwrap_or_else(|e| panic!("{name} to {format} re-decode: {e:?}"));
            assert_eq!(
                (back.width(), back.height()),
                (src.width(), src.height()),
                "{name} to {format}"
            );
        }
    }
}

#[test]
fn every_exif_orientation_comes_out_upright() {
    for o in 1..=8 {
        let img = decode(&read(&format!("orient-{o}.jpg")))
            .unwrap()
            .to_rgba8();
        assert_eq!(img.dimensions(), (96, 64), "orientation {o}");
        let (tl, br) = (img.get_pixel(4, 4), img.get_pixel(92, 60));
        assert!(
            tl[0] > 180 && tl[2] < 80,
            "orientation {o}: top-left isn't red: {tl:?}"
        );
        assert!(
            br[2] > 180 && br[0] < 80,
            "orientation {o}: bottom-right isn't blue: {br:?}"
        );
    }
}

#[test]
fn lossless_steps_keep_the_picture() {
    let bytes = read("progressive.jpg");
    let src = decode(&bytes).unwrap().to_rgba8();
    // To PNG, and four quarter turns, are the same picture.
    for ops in [
        serde_json::json!([]),
        serde_json::json!([{ "op": "rotate", "deg": 90 }, { "op": "rotate", "deg": 90 }, { "op": "rotate", "deg": 90 }, { "op": "rotate", "deg": 90 }]),
    ] {
        let out = run(&bytes, &pipe(ops, "png")).unwrap();
        let s = ssim(&src, &decode(&out.bytes).unwrap().to_rgba8());
        assert!(s >= 0.95, "SSIM {s}");
    }
    // A crop is the same pixels as the matching part of the source.
    let out = run(
        &bytes,
        &pipe(
            serde_json::json!([{ "op": "crop", "x": 0.25, "y": 0.25, "w": 0.5, "h": 0.5 }]),
            "png",
        ),
    )
    .unwrap();
    let got = decode(&out.bytes).unwrap().to_rgba8();
    let (cw, ch) = got.dimensions();
    assert!(
        (cw as i32 - 48).abs() <= 1 && (ch as i32 - 32).abs() <= 1,
        "crop size {cw}x{ch}"
    );
    let want = image::imageops::crop_imm(&src, 24, 16, cw, ch).to_image();
    let s = ssim(&want, &got);
    assert!(s >= 0.95, "crop SSIM {s}");
}

#[test]
fn bad_files_fail_with_a_message_never_a_crash() {
    for name in [
        "corrupt.jpg",
        "empty.jpg",
        "text-renamed.jpg",
        "sample.heic",
    ] {
        match run(&read(name), &pipe(serde_json::json!([]), "png")) {
            Err(Error::User(m)) => assert!(!m.is_empty(), "{name}"),
            other => panic!(
                "{name}: expected a user error, got {:?}",
                other.map(|o| o.bytes.len())
            ),
        }
    }
}

#[test]
fn truncated_and_random_bytes_never_panic() {
    let mut seed = 0x9E37_79B9u32;
    let mut rnd = move || {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        seed
    };
    for name in GOOD {
        let bytes = read(name);
        for k in 1..12 {
            let _ = run(
                &bytes[..bytes.len() * k / 12],
                &pipe(serde_json::json!([]), "png"),
            );
        }
        // Flip a few bytes past the header: decoders must report, not crash.
        for _ in 0..8 {
            let mut b = bytes.clone();
            for _ in 0..6 {
                let i = 16 + rnd() as usize % b.len().saturating_sub(16).max(1);
                if i < b.len() {
                    b[i] = rnd() as u8;
                }
            }
            let _ = run(&b, &pipe(serde_json::json!([]), "png"));
        }
    }
    for head in [
        &b"\xFF\xD8\xFF"[..],
        b"\x89PNG\r\n\x1a\n",
        b"GIF89a",
        b"RIFF\0\0\0\0WEBPVP8 ",
        b"BM",
        b"II*\0",
    ] {
        for n in [0usize, 10, 100, 1000] {
            let mut b = head.to_vec();
            b.extend((0..n).map(|_| rnd() as u8));
            let _ = run(&b, &pipe(serde_json::json!([]), "png"));
        }
    }
}

#[test]
fn avif_output_has_the_avif_brand() {
    for name in ["progressive.jpg", "alpha.png"] {
        let out = run(&read(name), &pipe(serde_json::json!([]), "avif")).unwrap();
        assert_eq!(&out.bytes[4..12], b"ftypavif", "{name}");
        assert!(
            out.bytes.len() > 100 && (out.width, out.height) == (96, 64),
            "{name}"
        );
    }
}
