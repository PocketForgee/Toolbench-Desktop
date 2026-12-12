//! Font containers: TTF/OTF ⇄ WOFF ⇄ WOFF2. Outlines are never touched; tables are unpacked and packed again.
//! WOFF2 output uses the "null" glyf transform (allowed by the spec): a little larger than Google's
//! encoder makes, but every browser reads it. WOFF2 input with transformed glyf/loca/hmtx is rebuilt.

use std::io::{Read, Write};

use crate::Error;

type Table = ([u8; 4], Vec<u8>);

fn bad(what: &str) -> Error {
    Error::User(format!("This font is damaged ({what})."))
}
fn u16_at(b: &[u8], o: usize) -> Result<u16, Error> {
    b.get(o..o + 2)
        .map(|x| u16::from_be_bytes([x[0], x[1]]))
        .ok_or_else(|| bad("cut short"))
}
fn u32_at(b: &[u8], o: usize) -> Result<u32, Error> {
    b.get(o..o + 4)
        .map(|x| u32::from_be_bytes([x[0], x[1], x[2], x[3]]))
        .ok_or_else(|| bad("cut short"))
}
fn tag_at(b: &[u8], o: usize) -> Result<[u8; 4], Error> {
    b.get(o..o + 4)
        .map(|x| [x[0], x[1], x[2], x[3]])
        .ok_or_else(|| bad("cut short"))
}
fn pad4(n: usize) -> usize {
    (n + 3) & !3
}
fn checksum(b: &[u8]) -> u32 {
    b.chunks(4).fold(0u32, |s, c| {
        let mut w = [0u8; 4];
        w[..c.len()].copy_from_slice(c);
        s.wrapping_add(u32::from_be_bytes(w))
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Sfnt,
    Woff,
    Woff2,
}

pub fn kind(b: &[u8]) -> Result<Kind, Error> {
    match b.get(..4) {
        Some(b"wOFF") => Ok(Kind::Woff),
        Some(b"wOF2") => Ok(Kind::Woff2),
        Some(b"ttcf") => Err(Error::User(
            "This is a font collection (TTC). Pick a single TTF or OTF.".into(),
        )),
        Some([0, 1, 0, 0]) | Some(b"OTTO") | Some(b"true") => Ok(Kind::Sfnt),
        _ => Err(Error::User(
            "Not a font. Pick TTF, OTF, WOFF or WOFF2.".into(),
        )),
    }
}

/// flavor (0x00010000 or 'OTTO') and the tables of a TTF/OTF.
pub fn read_sfnt(b: &[u8]) -> Result<(u32, Vec<Table>), Error> {
    let flavor = u32_at(b, 0)?;
    let n = u16_at(b, 4)? as usize;
    let mut out = Vec::with_capacity(n);
    for i in 0..n {
        let e = 12 + i * 16;
        let (off, len) = (u32_at(b, e + 8)? as usize, u32_at(b, e + 12)? as usize);
        let data = b
            .get(off..off + len)
            .ok_or_else(|| bad("a table runs past the end"))?;
        out.push((tag_at(b, e)?, data.to_vec()));
    }
    Ok((flavor, out))
}

/// A TTF/OTF from tables: sorted directory, 4-byte alignment, fresh checksums and head adjustment.
pub fn write_sfnt(flavor: u32, mut tables: Vec<Table>) -> Vec<u8> {
    tables.sort_by_key(|t| t.0);
    let n = tables.len();
    let es = (usize::BITS - 1 - n.max(1).leading_zeros()) as u16;
    let range = (1u16 << es) * 16;
    let mut out = Vec::new();
    out.extend_from_slice(&flavor.to_be_bytes());
    for v in [n as u16, range, es, n as u16 * 16 - range] {
        out.extend_from_slice(&v.to_be_bytes());
    }
    let mut off = 12 + 16 * n;
    let mut head_at = None;
    for (tag, data) in tables.iter_mut() {
        if tag == b"head" && data.len() >= 12 {
            data[8..12].fill(0);
        }
        out.extend_from_slice(tag);
        out.extend_from_slice(&checksum(data).to_be_bytes());
        out.extend_from_slice(&(off as u32).to_be_bytes());
        out.extend_from_slice(&(data.len() as u32).to_be_bytes());
        if tag == b"head" {
            head_at = Some(off);
        }
        off += pad4(data.len());
    }
    for (_, data) in &tables {
        out.extend_from_slice(data);
        out.resize(pad4(out.len()), 0);
    }
    if let Some(h) = head_at.filter(|h| h + 12 <= out.len()) {
        let adj = 0xB1B0_AFBAu32.wrapping_sub(checksum(&out));
        out[h + 8..h + 12].copy_from_slice(&adj.to_be_bytes());
    }
    out
}

// ---------- WOFF ----------
pub fn woff_decode(b: &[u8]) -> Result<(u32, Vec<Table>), Error> {
    let flavor = u32_at(b, 4)?;
    let n = u16_at(b, 12)? as usize;
    let mut out = Vec::with_capacity(n);
    for i in 0..n {
        let e = 44 + i * 20;
        let (off, comp, orig) = (
            u32_at(b, e + 4)? as usize,
            u32_at(b, e + 8)? as usize,
            u32_at(b, e + 12)? as usize,
        );
        let raw = b
            .get(off..off + comp)
            .ok_or_else(|| bad("a WOFF table runs past the end"))?;
        let data = if comp < orig {
            let mut v = Vec::with_capacity(orig);
            flate2::read::ZlibDecoder::new(raw)
                .take(orig as u64 + 1)
                .read_to_end(&mut v)
                .map_err(|_| bad("a WOFF table won't unpack"))?;
            if v.len() != orig {
                return Err(bad("a WOFF table has the wrong size"));
            }
            v
        } else {
            raw.to_vec()
        };
        out.push((tag_at(b, e)?, data));
    }
    Ok((flavor, out))
}

pub fn woff_encode(flavor: u32, mut tables: Vec<Table>) -> Vec<u8> {
    tables.sort_by_key(|t| t.0);
    let sfnt_size = 12 + 16 * tables.len() + tables.iter().map(|t| pad4(t.1.len())).sum::<usize>();
    let mut dir = Vec::new();
    let mut data = Vec::new();
    let base = 44 + 20 * tables.len();
    for (tag, t) in &tables {
        let mut z = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::best());
        let _ = z.write_all(t);
        let z = z.finish().unwrap_or_default();
        let body = if !z.is_empty() && z.len() < t.len() {
            &z
        } else {
            t
        };
        dir.extend_from_slice(tag);
        for v in [
            (base + data.len()) as u32,
            body.len() as u32,
            t.len() as u32,
            checksum(t),
        ] {
            dir.extend_from_slice(&v.to_be_bytes());
        }
        data.extend_from_slice(body);
        data.resize(pad4(data.len()), 0);
    }
    let mut out = Vec::new();
    out.extend_from_slice(b"wOFF");
    out.extend_from_slice(&flavor.to_be_bytes());
    out.extend_from_slice(&((base + data.len()) as u32).to_be_bytes());
    out.extend_from_slice(&(tables.len() as u16).to_be_bytes());
    out.extend_from_slice(&[0, 0]);
    out.extend_from_slice(&(sfnt_size as u32).to_be_bytes());
    out.extend_from_slice(&[0, 1, 0, 0]);
    out.extend_from_slice(&[0; 20]);
    out.extend(dir);
    out.extend(data);
    out
}

// ---------- WOFF2 ----------
const KNOWN: [&[u8; 4]; 63] = [
    b"cmap", b"head", b"hhea", b"hmtx", b"maxp", b"name", b"OS/2", b"post", b"cvt ", b"fpgm",
    b"glyf", b"loca", b"prep", b"CFF ", b"VORG", b"EBDT", b"EBLC", b"gasp", b"hdmx", b"kern",
    b"LTSH", b"PCLT", b"VDMX", b"vhea", b"vmtx", b"BASE", b"GDEF", b"GPOS", b"GSUB", b"EBSC",
    b"JSTF", b"MATH", b"CBDT", b"CBLC", b"COLR", b"CPAL", b"SVG ", b"sbix", b"acnt", b"avar",
    b"bdat", b"bloc", b"bsln", b"cvar", b"fdsc", b"feat", b"fmtx", b"fvar", b"gvar", b"hsty",
    b"just", b"lcar", b"mort", b"morx", b"opbd", b"prop", b"trak", b"Zapf", b"Silf", b"Glat",
    b"Gloc", b"Feat", b"Sill",
];

struct Cur<'a> {
    b: &'a [u8],
    p: usize,
}
impl<'a> Cur<'a> {
    fn u8(&mut self) -> Result<u8, Error> {
        let v = *self
            .b
            .get(self.p)
            .ok_or_else(|| bad("WOFF2 data ends early"))?;
        self.p += 1;
        Ok(v)
    }
    fn u16(&mut self) -> Result<u16, Error> {
        let v = u16_at(self.b, self.p)?;
        self.p += 2;
        Ok(v)
    }
    fn i16(&mut self) -> Result<i16, Error> {
        Ok(self.u16()? as i16)
    }
    fn u32(&mut self) -> Result<u32, Error> {
        let v = u32_at(self.b, self.p)?;
        self.p += 4;
        Ok(v)
    }
    fn take(&mut self, n: usize) -> Result<&'a [u8], Error> {
        let v = self
            .b
            .get(self.p..self.p + n)
            .ok_or_else(|| bad("WOFF2 data ends early"))?;
        self.p += n;
        Ok(v)
    }
    fn base128(&mut self) -> Result<u32, Error> {
        let mut v: u32 = 0;
        for i in 0..5 {
            let x = self.u8()?;
            if i == 0 && x == 0x80 {
                return Err(bad("bad WOFF2 number"));
            }
            if v & 0xFE00_0000 != 0 {
                return Err(bad("WOFF2 number too big"));
            }
            v = (v << 7) | (x & 0x7F) as u32;
            if x & 0x80 == 0 {
                return Ok(v);
            }
        }
        Err(bad("bad WOFF2 number"))
    }
    fn u255(&mut self) -> Result<u16, Error> {
        Ok(match self.u8()? {
            253 => self.u16()?,
            255 => 253 + self.u8()? as u16,
            254 => 506 + self.u8()? as u16,
            c => c as u16,
        })
    }
}

fn base128_bytes(mut v: u32) -> Vec<u8> {
    let mut out = vec![(v & 0x7F) as u8];
    v >>= 7;
    while v > 0 {
        out.insert(0, (v & 0x7F) as u8 | 0x80);
        v >>= 7;
    }
    out
}

struct Woff2Entry {
    tag: [u8; 4],
    version: u8,
    orig: usize,
    len: usize,
}

pub fn woff2_decode(b: &[u8]) -> Result<(u32, Vec<Table>), Error> {
    let mut c = Cur { b, p: 4 };
    let flavor = c.u32()?;
    if flavor == u32::from_be_bytes(*b"ttcf") {
        return Err(Error::User(
            "WOFF2 font collections aren't supported. Pick a single font.".into(),
        ));
    }
    c.u32()?;
    let n = c.u16()? as usize;
    c.u16()?;
    c.u32()?;
    let comp_size = c.u32()? as usize;
    c.p = 48;
    let mut dir = Vec::with_capacity(n);
    for _ in 0..n {
        let flags = c.u8()?;
        let tag = if flags & 0x3F == 63 {
            tag_at(b, c.p).inspect(|_| c.p += 4)?
        } else {
            *KNOWN[(flags & 0x3F) as usize]
        };
        let version = flags >> 6;
        let orig = c.base128()? as usize;
        let transformed = if &tag == b"glyf" || &tag == b"loca" {
            version == 0
        } else {
            version != 0
        };
        let len = if transformed {
            c.base128()? as usize
        } else {
            orig
        };
        dir.push(Woff2Entry {
            tag,
            version,
            orig,
            len,
        });
    }
    let total: usize = dir.iter().map(|e| e.len).sum();
    if total > 256 << 20 {
        return Err(Error::User("This font unpacks to over 256 MB.".into()));
    }
    let packed = c.take(comp_size)?;
    let mut data = Vec::with_capacity(total);
    brotli::Decompressor::new(packed, 4096)
        .take(total as u64 + 1)
        .read_to_end(&mut data)
        .map_err(|_| bad("the WOFF2 data won't unpack"))?;
    if data.len() != total {
        return Err(bad("the WOFF2 tables have the wrong size"));
    }
    let mut at = 0;
    let mut raw: Vec<(&Woff2Entry, &[u8])> = Vec::new();
    for e in &dir {
        raw.push((e, &data[at..at + e.len]));
        at += e.len;
    }
    let find = |t: &[u8; 4]| raw.iter().find(|(e, _)| &e.tag == t);
    let mut tables: Vec<Table> = Vec::new();
    let mut x_mins: Option<Vec<i16>> = None;
    if let Some((_, glyf)) = find(b"glyf").filter(|(e, _)| e.version == 0) {
        let (g, l, mins) = rebuild_glyf(glyf)?;
        tables.push((*b"glyf", g));
        tables.push((*b"loca", l));
        x_mins = Some(mins);
    }
    for (e, d) in &raw {
        if (&e.tag == b"glyf" || &e.tag == b"loca") && x_mins.is_some() {
            continue;
        }
        if &e.tag == b"hmtx" && e.version == 1 {
            let mins = x_mins.as_ref().ok_or_else(|| bad("hmtx needs glyf"))?;
            let hhea = find(b"hhea").ok_or_else(|| bad("no hhea"))?.1;
            tables.push((
                *b"hmtx",
                rebuild_hmtx(d, u16_at(hhea, 34)? as usize, mins, e.orig)?,
            ));
            continue;
        }
        tables.push((e.tag, d.to_vec()));
    }
    Ok((flavor, tables))
}

/// glyf, loca, and each glyph's xMin (for hmtx).
type Glyf = (Vec<u8>, Vec<u8>, Vec<i16>);

/// glyf and loca from the WOFF2 transformed glyf table.
fn rebuild_glyf(t: &[u8]) -> Result<Glyf, Error> {
    let mut h = Cur { b: t, p: 0 };
    h.u16()?;
    let options = h.u16()?;
    let num = h.u16()? as usize;
    let long = h.u16()? != 0;
    let sizes: Vec<usize> = (0..7)
        .map(|_| h.u32().map(|v| v as usize))
        .collect::<Result<_, _>>()?;
    let mut streams = Vec::with_capacity(7);
    let mut p = h.p;
    for s in &sizes {
        streams.push(
            t.get(p..p + s)
                .ok_or_else(|| bad("glyf streams run past the end"))?,
        );
        p += s;
    }
    let overlap = if options & 1 != 0 {
        Some(
            t.get(p..p + num.div_ceil(8))
                .ok_or_else(|| bad("cut short"))?,
        )
    } else {
        None
    };
    let [n_contour, n_points, flags, glyphs, composites, bbox, instr] =
        [0, 1, 2, 3, 4, 5, 6].map(|i| Cur {
            b: streams[i],
            p: 0,
        });
    let (mut n_contour, mut n_points, mut flags, mut glyphs, mut composites, mut bbox, mut instr) =
        (n_contour, n_points, flags, glyphs, composites, bbox, instr);
    let bitmap_len = num.div_ceil(32) * 4;
    let bitmap = bbox.take(bitmap_len)?;
    let mut glyf = Vec::new();
    let mut loca = Vec::with_capacity(num + 1);
    let mut mins = Vec::with_capacity(num);
    for i in 0..num {
        loca.push(glyf.len());
        let nc = n_contour.i16()?;
        let has_bbox = bitmap[i >> 3] & (0x80 >> (i & 7)) != 0;
        if nc == 0 {
            if has_bbox {
                return Err(bad("an empty glyph has a box"));
            }
            mins.push(0);
            continue;
        }
        let start = glyf.len();
        glyf.extend_from_slice(&nc.to_be_bytes());
        glyf.extend_from_slice(&[0; 8]);
        if nc > 0 {
            let mut ends = Vec::with_capacity(nc as usize);
            let mut total = 0usize;
            for _ in 0..nc {
                total += n_points.u255()? as usize;
                ends.push(total - 1);
            }
            let fl = flags.take(total)?;
            let mut pts = Vec::with_capacity(total);
            let (mut x, mut y) = (0i32, 0i32);
            for &f in fl {
                let on = f & 0x80 == 0;
                let f = (f & 0x7F) as i32;
                let s = |flag: i32, v: i32| if flag & 1 != 0 { v } else { -v };
                let (dx, dy) = if f < 10 {
                    (0, s(f, ((f & 14) << 7) + glyphs.u8()? as i32))
                } else if f < 20 {
                    (s(f, (((f - 10) & 14) << 7) + glyphs.u8()? as i32), 0)
                } else if f < 84 {
                    let (b0, b1) = (f - 20, glyphs.u8()? as i32);
                    (
                        s(f, 1 + (b0 & 0x30) + (b1 >> 4)),
                        s(f >> 1, 1 + ((b0 & 0x0C) << 2) + (b1 & 0x0F)),
                    )
                } else if f < 120 {
                    let (b0, d) = (f - 84, glyphs.take(2)?);
                    (
                        s(f, 1 + ((b0 / 12) << 8) + d[0] as i32),
                        s(f >> 1, 1 + (((b0 % 12) >> 2) << 8) + d[1] as i32),
                    )
                } else if f < 124 {
                    let d = glyphs.take(3)?;
                    (
                        s(f, ((d[0] as i32) << 4) + (d[1] as i32 >> 4)),
                        s(f >> 1, ((d[1] as i32 & 0x0F) << 8) + d[2] as i32),
                    )
                } else {
                    let d = glyphs.take(4)?;
                    (
                        s(f, ((d[0] as i32) << 8) + d[1] as i32),
                        s(f >> 1, ((d[2] as i32) << 8) + d[3] as i32),
                    )
                };
                x += dx;
                y += dy;
                pts.push((x, y, on));
            }
            let ilen = glyphs.u255()? as usize;
            let code = instr.take(ilen)?;
            for e in &ends {
                glyf.extend_from_slice(&(*e as u16).to_be_bytes());
            }
            glyf.extend_from_slice(&(ilen as u16).to_be_bytes());
            glyf.extend_from_slice(code);
            // Flags and coordinates in the usual short/same encoding.
            let (mut xs, mut ys, mut fs) = (Vec::new(), Vec::new(), Vec::new());
            let (mut px, mut py) = (0i32, 0i32);
            for (k, &(x, y, on)) in pts.iter().enumerate() {
                let mut f = on as u8;
                if k == 0 && overlap.is_some_and(|o| o[i >> 3] & (0x80 >> (i & 7)) != 0) {
                    f |= 0x40;
                }
                let (dx, dy) = (x - px, y - py);
                if dx == 0 {
                    f |= 0x10;
                } else if dx.abs() < 256 {
                    f |= 0x02 | if dx > 0 { 0x10 } else { 0 };
                    xs.push(dx.unsigned_abs() as u8);
                } else {
                    xs.extend_from_slice(&(dx as i16).to_be_bytes());
                }
                if dy == 0 {
                    f |= 0x20;
                } else if dy.abs() < 256 {
                    f |= 0x04 | if dy > 0 { 0x20 } else { 0 };
                    ys.push(dy.unsigned_abs() as u8);
                } else {
                    ys.extend_from_slice(&(dy as i16).to_be_bytes());
                }
                fs.push(f);
                (px, py) = (x, y);
            }
            glyf.extend(fs);
            glyf.extend(xs);
            glyf.extend(ys);
            let b = if has_bbox {
                [bbox.i16()?, bbox.i16()?, bbox.i16()?, bbox.i16()?]
            } else {
                let (mut x0, mut y0, mut x1, mut y1) = (i32::MAX, i32::MAX, i32::MIN, i32::MIN);
                for &(x, y, _) in &pts {
                    (x0, y0, x1, y1) = (x0.min(x), y0.min(y), x1.max(x), y1.max(y));
                }
                if pts.is_empty() {
                    [0; 4]
                } else {
                    [x0 as i16, y0 as i16, x1 as i16, y1 as i16]
                }
            };
            for (k, v) in b.iter().enumerate() {
                glyf[start + 2 + k * 2..start + 4 + k * 2].copy_from_slice(&v.to_be_bytes());
            }
            mins.push(b[0]);
        } else {
            if !has_bbox {
                return Err(bad("a composite glyph has no box"));
            }
            let mut has_instr = false;
            loop {
                let f = composites.u16()?;
                let mut n = 4 + if f & 1 != 0 { 4 } else { 2 };
                n += if f & 8 != 0 {
                    2
                } else if f & 0x40 != 0 {
                    4
                } else if f & 0x80 != 0 {
                    8
                } else {
                    0
                };
                composites.p -= 2;
                glyf.extend_from_slice(composites.take(n)?);
                has_instr |= f & 0x100 != 0;
                if f & 0x20 == 0 {
                    break;
                }
            }
            if has_instr {
                let ilen = glyphs.u255()? as usize;
                glyf.extend_from_slice(&(ilen as u16).to_be_bytes());
                glyf.extend_from_slice(instr.take(ilen)?);
            }
            let b = [bbox.i16()?, bbox.i16()?, bbox.i16()?, bbox.i16()?];
            for (k, v) in b.iter().enumerate() {
                glyf[start + 2 + k * 2..start + 4 + k * 2].copy_from_slice(&v.to_be_bytes());
            }
            mins.push(b[0]);
        }
        glyf.resize(pad4(glyf.len()), 0);
    }
    loca.push(glyf.len());
    let mut l = Vec::new();
    for o in loca {
        if long {
            l.extend_from_slice(&(o as u32).to_be_bytes());
        } else {
            l.extend_from_slice(&((o / 2) as u16).to_be_bytes());
        }
    }
    Ok((glyf, l, mins))
}

fn rebuild_hmtx(t: &[u8], n_h: usize, mins: &[i16], orig: usize) -> Result<Vec<u8>, Error> {
    let mut c = Cur { b: t, p: 0 };
    let flags = c.u8()?;
    let adv: Vec<u16> = (0..n_h).map(|_| c.u16()).collect::<Result<_, _>>()?;
    let lsb = |c: &mut Cur, i: usize, absent: bool| -> Result<i16, Error> {
        if absent {
            Ok(mins.get(i).copied().unwrap_or(0))
        } else {
            c.i16()
        }
    };
    let mut out = Vec::with_capacity(orig);
    let mut lsbs = Vec::new();
    for i in 0..n_h {
        lsbs.push(lsb(&mut c, i, flags & 1 != 0)?);
    }
    for i in 0..n_h {
        out.extend_from_slice(&adv[i].to_be_bytes());
        out.extend_from_slice(&lsbs[i].to_be_bytes());
    }
    for i in n_h..mins.len() {
        out.extend_from_slice(&lsb(&mut c, i, flags & 2 != 0)?.to_be_bytes());
    }
    Ok(out)
}

pub fn woff2_encode(flavor: u32, mut tables: Vec<Table>) -> Result<Vec<u8>, Error> {
    tables.sort_by_key(|t| t.0);
    let mut dir = Vec::new();
    let mut data = Vec::new();
    for (tag, t) in &tables {
        let null = if tag == b"glyf" || tag == b"loca" {
            3 << 6
        } else {
            0
        };
        match KNOWN.iter().position(|k| *k == tag) {
            Some(i) => dir.push(i as u8 | null),
            None => {
                dir.push(63 | null);
                dir.extend_from_slice(tag);
            }
        }
        dir.extend(base128_bytes(t.len() as u32));
        data.extend_from_slice(t);
    }
    let quality = if data.len() < 2 << 20 { 11 } else { 9 };
    let mut packed = Vec::new();
    {
        let mut w = brotli::CompressorWriter::with_params(
            &mut packed,
            4096,
            &brotli::enc::BrotliEncoderParams {
                quality,
                lgwin: 22,
                mode: brotli::enc::backward_references::BrotliEncoderMode::BROTLI_MODE_FONT,
                ..Default::default()
            },
        );
        w.write_all(&data)?;
    }
    let sfnt_size = 12 + 16 * tables.len() + tables.iter().map(|t| pad4(t.1.len())).sum::<usize>();
    let len = 48 + dir.len() + packed.len();
    let mut out = Vec::with_capacity(pad4(len));
    out.extend_from_slice(b"wOF2");
    out.extend_from_slice(&flavor.to_be_bytes());
    out.extend_from_slice(&(pad4(len) as u32).to_be_bytes());
    out.extend_from_slice(&(tables.len() as u16).to_be_bytes());
    out.extend_from_slice(&[0, 0]);
    out.extend_from_slice(&(sfnt_size as u32).to_be_bytes());
    out.extend_from_slice(&(packed.len() as u32).to_be_bytes());
    out.extend_from_slice(&[0, 1, 0, 0]);
    out.extend_from_slice(&[0; 20]);
    out.extend(dir);
    out.extend(packed);
    out.resize(pad4(len), 0);
    Ok(out)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Target {
    /// TTF, or OTF when the outlines are CFF.
    Sfnt,
    Woff,
    Woff2,
}

/// Converts and returns the bytes and the file extension.
pub fn convert(b: &[u8], to: Target) -> Result<(Vec<u8>, &'static str), Error> {
    let (flavor, tables) = match kind(b)? {
        Kind::Sfnt => read_sfnt(b)?,
        Kind::Woff => woff_decode(b)?,
        Kind::Woff2 => woff2_decode(b)?,
    };
    if !tables.iter().any(|t| &t.0 == b"head") {
        return Err(bad("no head table"));
    }
    Ok(match to {
        Target::Sfnt => (
            write_sfnt(flavor, tables),
            if flavor == u32::from_be_bytes(*b"OTTO") {
                "otf"
            } else {
                "ttf"
            },
        ),
        Target::Woff => (woff_encode(flavor, tables), "woff"),
        Target::Woff2 => (woff2_encode(flavor, tables)?, "woff2"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const CAVEAT: &[u8] = include_bytes!("../../../src/design/fonts/caveat-latin-600-normal.woff2");
    const INTER: &[u8] = include_bytes!("../../../src/design/fonts/inter-latin-opsz-normal.woff2");

    /// Every glyph in loca/glyf has a valid header with its box inside the font's box.
    fn check_glyphs(tables: &[Table]) {
        let get = |t: &[u8; 4]| &tables.iter().find(|x| &x.0 == t).unwrap().1;
        let (head, maxp, loca, glyf) = (get(b"head"), get(b"maxp"), get(b"loca"), get(b"glyf"));
        let long = u16_at(head, 50).unwrap() == 1;
        let n = u16_at(maxp, 4).unwrap() as usize;
        let off = |i: usize| {
            if long {
                u32_at(loca, i * 4).unwrap() as usize
            } else {
                u16_at(loca, i * 2).unwrap() as usize * 2
            }
        };
        let (fx0, fy0, fx1, fy1) = [36, 38, 40, 42]
            .map(|o| u16_at(head, o).unwrap() as i16)
            .into();
        let mut drawn = 0;
        for i in 0..n {
            let (s, e) = (off(i), off(i + 1));
            assert!(s <= e && e <= glyf.len(), "glyph {i}");
            if s == e {
                continue;
            }
            drawn += 1;
            let [x0, y0, x1, y1] = [2, 4, 6, 8].map(|k| u16_at(glyf, s + k).unwrap() as i16);
            assert!(
                x0 <= x1 && y0 <= y1 && x0 >= fx0 && y0 >= fy0 && x1 <= fx1 && y1 <= fy1,
                "glyph {i} box"
            );
        }
        assert!(drawn > 50);
    }

    #[test]
    fn real_woff2_rebuilds_and_round_trips_through_every_format() {
        for font in [CAVEAT, INTER] {
            let (flavor, tables) = woff2_decode(font).unwrap();
            check_glyphs(&tables);
            let ttf = write_sfnt(flavor, tables.clone());
            let (f2, mut t2) = read_sfnt(&ttf).unwrap();
            assert_eq!(f2, flavor);
            // checkSumAdjustment makes the whole file sum to the magic number.
            assert_eq!(checksum(&ttf), 0xB1B0_AFBA);
            for to in [Target::Woff, Target::Woff2] {
                let (packed, _) = convert(&ttf, to).unwrap();
                let (back, _) = convert(&packed, Target::Sfnt).unwrap();
                assert_eq!(back, ttf, "{to:?}");
            }
            // Same tables after the trip (head differs only in its adjustment).
            t2.sort_by_key(|t| t.0);
            let mut t1 = tables;
            t1.sort_by_key(|t| t.0);
            assert_eq!(
                t1.iter().map(|t| t.0).collect::<Vec<_>>(),
                t2.iter().map(|t| t.0).collect::<Vec<_>>()
            );
            let woff2 = convert(&ttf, Target::Woff2).unwrap().0;
            assert!(
                woff2.len() < ttf.len() / 2,
                "WOFF2 {} vs TTF {}",
                woff2.len(),
                ttf.len()
            );
        }
    }

    #[test]
    fn junk_and_collections_are_refused() {
        assert!(matches!(
            convert(b"hello world!", Target::Woff),
            Err(Error::User(_))
        ));
        assert!(matches!(
            convert(b"ttcf\0\0\0\0", Target::Woff),
            Err(Error::User(_))
        ));
        let mut cut = CAVEAT[..200].to_vec();
        cut[8..12].copy_from_slice(&[0, 0, 0, 200]);
        assert!(convert(&cut, Target::Sfnt).is_err());
    }
}
