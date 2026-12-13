//! Changes the dates a camera wrote (DateTime, DateTimeOriginal, DateTimeDigitized) in place: the 19 characters
//! of each are rewritten and nothing else in the file moves, so the photo itself is untouched.

use crate::Error;

/// Days since 1970-01-01 (Howard Hinnant's civil calendar).
fn days(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * ((m + 9) % 12) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

pub(crate) fn civil(z: i64) -> (i64, i64, i64) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + i64::from(m <= 2), m, d)
}

/// "2026:12:13 10:11:12" to seconds since 1970, or None.
pub fn parse(s: &str) -> Option<i64> {
    let b = s.as_bytes();
    if b.len() < 19
        || b[4] != b':'
        || b[7] != b':'
        || b[10] != b' '
        || b[13] != b':'
        || b[16] != b':'
    {
        return None;
    }
    let n = |a: usize, z: usize| s.get(a..z)?.parse::<i64>().ok();
    let (y, mo, d, h, mi, se) = (
        n(0, 4)?,
        n(5, 7)?,
        n(8, 10)?,
        n(11, 13)?,
        n(14, 16)?,
        n(17, 19)?,
    );
    if !(1..=12).contains(&mo) || !(1..=31).contains(&d) || h > 23 || mi > 59 || se > 60 {
        return None;
    }
    Some(days(y, mo, d) * 86_400 + h * 3600 + mi * 60 + se)
}

pub fn format(t: i64) -> String {
    let (y, m, d) = civil(t.div_euclid(86_400));
    let s = t.rem_euclid(86_400);
    format!(
        "{y:04}:{m:02}:{d:02} {:02}:{:02}:{:02}",
        s / 3600,
        s / 60 % 60,
        s % 60
    )
}

pub enum Change {
    Shift(i64),
    Set(i64),
}

/// Where the TIFF block starts: the whole file for TIFF, the EXIF segment for JPEG.
fn tiff_start(b: &[u8]) -> Result<usize, Error> {
    if b.starts_with(b"II*\0") || b.starts_with(b"MM\0*") {
        return Ok(0);
    }
    if !b.starts_with(&[0xFF, 0xD8]) {
        return Err(Error::User(
            "Only JPEG and TIFF photos keep camera dates this tool can change.".into(),
        ));
    }
    let mut i = 2;
    while i + 4 <= b.len() && b[i] == 0xFF {
        let marker = b[i + 1];
        if marker == 0xDA || marker == 0xD9 {
            break;
        }
        let len = ((b[i + 2] as usize) << 8) | b[i + 3] as usize;
        if marker == 0xE1 && b.get(i + 4..i + 10) == Some(b"Exif\0\0") {
            return Ok(i + 10);
        }
        i += 2 + len;
    }
    Err(Error::User(
        "This photo has no camera data (EXIF), so it has no date to change.".into(),
    ))
}

/// The file with every camera date changed, and how many were changed.
pub fn change_dates(bytes: &[u8], c: &Change) -> Result<(Vec<u8>, usize), Error> {
    let base = tiff_start(bytes)?;
    let t = &bytes[base..];
    let le = t.get(..2) == Some(b"II");
    let u16_at = |o: usize| {
        t.get(o..o + 2).map(|x| {
            if le {
                u16::from_le_bytes([x[0], x[1]])
            } else {
                u16::from_be_bytes([x[0], x[1]])
            }
        })
    };
    let u32_at = |o: usize| {
        t.get(o..o + 4).map(|x| {
            let a = [x[0], x[1], x[2], x[3]];
            if le {
                u32::from_le_bytes(a)
            } else {
                u32::from_be_bytes(a)
            }
        })
    };
    let entries = |ifd: usize| -> Vec<usize> {
        let n = u16_at(ifd).unwrap_or(0) as usize;
        (0..n.min(512))
            .map(|k| ifd + 2 + k * 12)
            .filter(|e| e + 12 <= t.len())
            .collect()
    };
    let mut spots = Vec::new();
    let ifd0 = u32_at(4).unwrap_or(0) as usize;
    for e in entries(ifd0) {
        match u16_at(e) {
            Some(0x0132) => spots.push(e),
            Some(0x8769) => {
                let sub = u32_at(e + 8).unwrap_or(0) as usize;
                spots.extend(
                    entries(sub)
                        .into_iter()
                        .filter(|&s| matches!(u16_at(s), Some(0x9003 | 0x9004))),
                );
            }
            _ => {}
        }
    }
    let mut out = bytes.to_vec();
    let mut n = 0;
    for e in spots {
        // ASCII (type 2), 20 bytes with the NUL, stored at an offset.
        if u16_at(e + 2) != Some(2) || u32_at(e + 4).unwrap_or(0) < 19 {
            continue;
        }
        let off = base + u32_at(e + 8).unwrap_or(0) as usize;
        let Some(old) = out
            .get(off..off + 19)
            .and_then(|s| std::str::from_utf8(s).ok())
            .and_then(parse)
        else {
            continue;
        };
        let new = match c {
            Change::Shift(s) => old + s,
            Change::Set(s) => *s,
        };
        if !(days(1, 1, 1) * 86_400..days(10_000, 1, 1) * 86_400).contains(&new) {
            return Err(Error::User(
                "That would move the date outside the years 1 to 9999.".into(),
            ));
        }
        out[off..off + 19].copy_from_slice(format(new).as_bytes());
        n += 1;
    }
    if n == 0 {
        return Err(Error::User(
            "This photo has camera data but no date in it to change.".into(),
        ));
    }
    Ok((out, n))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A JPEG header with IFD0 (DateTime) and an EXIF IFD (DateTimeOriginal), little-endian.
    fn jpeg() -> Vec<u8> {
        let mut t = b"II*\0\x08\0\0\0".to_vec();
        let entry = |t: &mut Vec<u8>, tag: u16, typ: u16, count: u32, val: u32| {
            for v in [
                tag.to_le_bytes().to_vec(),
                typ.to_le_bytes().to_vec(),
                count.to_le_bytes().to_vec(),
                val.to_le_bytes().to_vec(),
            ] {
                t.extend_from_slice(&v);
            }
        };
        // IFD0 at 8: 2 entries (8+2+24+4 = 38), sub-IFD at 38: 1 entry (38+2+12+4 = 56), strings at 56 and 76.
        t.extend_from_slice(&2u16.to_le_bytes());
        entry(&mut t, 0x0132, 2, 20, 56);
        entry(&mut t, 0x8769, 4, 1, 38);
        t.extend_from_slice(&0u32.to_le_bytes());
        t.extend_from_slice(&1u16.to_le_bytes());
        entry(&mut t, 0x9003, 2, 20, 76);
        t.extend_from_slice(&0u32.to_le_bytes());
        t.extend_from_slice(b"2024:02:29 23:30:00\0");
        t.extend_from_slice(b"2024:02:29 23:30:00\0");
        let mut j = vec![0xFF, 0xD8, 0xFF, 0xE1];
        j.extend_from_slice(&((t.len() + 8) as u16).to_be_bytes());
        j.extend_from_slice(b"Exif\0\0");
        j.extend_from_slice(&t);
        j.extend_from_slice(&[0xFF, 0xD9]);
        j
    }

    #[test]
    fn shifts_across_a_leap_day_and_sets_exactly() {
        assert_eq!(
            format(parse("2024:02:29 23:30:00").unwrap() + 3600),
            "2024:03:01 00:30:00"
        );
        assert_eq!(
            format(parse("1969:12:31 23:59:59").unwrap() + 1),
            "1970:01:01 00:00:00"
        );
        let src = jpeg();
        let (out, n) = change_dates(&src, &Change::Shift(3600)).unwrap();
        assert_eq!(n, 2);
        assert_eq!(out.len(), src.len());
        let s = String::from_utf8_lossy(&out);
        assert_eq!(s.matches("2024:03:01 00:30:00").count(), 2);
        let (out, _) =
            change_dates(&src, &Change::Set(parse("2020:01:02 03:04:05").unwrap())).unwrap();
        assert_eq!(
            String::from_utf8_lossy(&out)
                .matches("2020:01:02 03:04:05")
                .count(),
            2
        );
        assert!(change_dates(b"\x89PNG\r\n", &Change::Shift(1)).is_err());
        assert!(change_dates(&[0xFF, 0xD8, 0xFF, 0xD9], &Change::Shift(1)).is_err());
        assert!(parse("2024:13:01 00:00:00").is_none());
    }
}
