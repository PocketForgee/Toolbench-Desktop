//! Documents to PDF (invoices, letters, certificates, labels, plain text): text, tables, images and rows of
//! blocks, laid out on pages with Inter embedded as a subset, so the text stays selectable and searchable.
//! The fonts are static Inter 400/600 made by tools/make-pdf-fonts.py.
// shortcut: no kerning, ligatures or right-to-left shaping; add a shaper if scripts beyond Latin are needed.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fmt::Write as _;
use std::io::Write as _;
use std::sync::OnceLock;

use base64::Engine as _;
use serde::Deserialize;

use crate::{Error, font};

const MM: f32 = 72.0 / 25.4;
const INTER: [&[u8]; 2] = [
    include_bytes!("../assets/inter-400.woff2"),
    include_bytes!("../assets/inter-600.woff2"),
];
const NAMES: [&str; 2] = ["TKITAA+Inter-Regular", "TKITAB+Inter-SemiBold"];

// ---------- the document ----------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Doc {
    /// "a4", "letter", "legal", "a5", "a6" or "WxH" in millimetres.
    #[serde(default = "a4")]
    pub page: String,
    #[serde(default)]
    pub landscape: bool,
    #[serde(default = "eighteen")]
    pub margin_mm: f32,
    pub blocks: Vec<Block>,
    /// Bottom line on every page; `{page}` and `{pages}` are filled in.
    #[serde(default)]
    pub footer: String,
    #[serde(default)]
    pub title: String,
    /// A picture (base64 PNG/JPEG) filling every page, under everything else.
    #[serde(default)]
    pub background: String,
    /// A frame colour drawn inside the margins of every page (certificates); empty for none.
    #[serde(default)]
    pub border: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Block {
    #[serde(rename_all = "camelCase")]
    Text {
        text: String,
        #[serde(default = "ten")]
        size: f32,
        #[serde(default)]
        bold: bool,
        #[serde(default)]
        color: String,
        /// left, center or right.
        #[serde(default)]
        align: String,
        /// Space after, in points; below 0 means half the size.
        #[serde(default = "neg")]
        gap: f32,
    },
    #[serde(rename_all = "camelCase")]
    Table {
        cols: Vec<Col>,
        #[serde(default)]
        head: Vec<String>,
        rows: Vec<Vec<String>>,
        #[serde(default = "nine")]
        size: f32,
        /// Header background; empty for none.
        #[serde(default)]
        fill: String,
        /// Colour of the line under each row; empty for none.
        #[serde(default)]
        lines: String,
        /// Rows set in bold (totals).
        #[serde(default)]
        bold_rows: Vec<usize>,
    },
    /// Blocks side by side; never split across pages.
    #[serde(rename_all = "camelCase")]
    Row {
        cols: Vec<f32>,
        cells: Vec<Vec<Block>>,
        #[serde(default)]
        height_mm: f32,
        #[serde(default)]
        border: String,
        #[serde(default)]
        fill: String,
        #[serde(default)]
        pad_mm: f32,
        #[serde(default)]
        gap_mm: f32,
    },
    #[serde(rename_all = "camelCase")]
    Image {
        data: String,
        #[serde(default)]
        width_mm: f32,
        #[serde(default)]
        height_mm: f32,
        #[serde(default)]
        align: String,
    },
    Rule {
        #[serde(default)]
        color: String,
        #[serde(default = "half")]
        width: f32,
    },
    Space {
        mm: f32,
    },
    Break,
    /// A block placed at a spot measured from the page's top-left corner (not the margin), for designs such as
    /// cards and posters. It doesn't move the flow.
    #[serde(rename_all = "camelCase")]
    At {
        x_mm: f32,
        y_mm: f32,
        w_mm: f32,
        block: Box<Block>,
    },
    /// A rectangle (corners rounded by `radius_mm`), an ellipse, or a line from (x, y) to (x + w, y + h), placed
    /// from the page's top-left corner.
    #[serde(rename_all = "camelCase")]
    Shape {
        #[serde(default)]
        kind: String,
        x_mm: f32,
        y_mm: f32,
        w_mm: f32,
        h_mm: f32,
        #[serde(default)]
        fill: String,
        #[serde(default)]
        stroke: String,
        /// Stroke width in points.
        #[serde(default = "one")]
        width: f32,
        #[serde(default)]
        radius_mm: f32,
    },
}

#[derive(Debug, Clone, Deserialize)]
pub struct Col {
    #[serde(default = "one")]
    pub w: f32,
    #[serde(default)]
    pub align: String,
}

fn a4() -> String {
    "a4".into()
}
fn eighteen() -> f32 {
    18.0
}
fn ten() -> f32 {
    10.0
}
fn nine() -> f32 {
    9.0
}
fn neg() -> f32 {
    -1.0
}
fn half() -> f32 {
    0.5
}
fn one() -> f32 {
    1.0
}

pub fn page_size(name: &str, landscape: bool) -> Result<(f32, f32), Error> {
    let (w, h) = match name {
        "a3" => (841.89, 1190.55),
        "a4" => (595.28, 841.89),
        "letter" => (612.0, 792.0),
        "legal" => (612.0, 1008.0),
        "a5" => (419.53, 595.28),
        "a6" => (297.64, 419.53),
        other => {
            let (w, h) = other
                .split_once('x')
                .and_then(|(w, h)| {
                    Some((w.trim().parse::<f32>().ok()?, h.trim().parse::<f32>().ok()?))
                })
                .filter(|(w, h)| (20.0..=2000.0).contains(w) && (20.0..=2000.0).contains(h))
                .ok_or_else(|| Error::User("Pick a page size.".into()))?;
            (w * MM, h * MM)
        }
    };
    Ok(if landscape == (w > h) { (w, h) } else { (h, w) })
}

// ---------- fonts ----------

type Table = ([u8; 4], Vec<u8>);

pub(crate) struct Face {
    tables: Vec<Table>,
    cmap: HashMap<u32, u16>,
    adv: Vec<u16>,
    upem: f32,
    ascent: f32,
    descent: f32,
    cap: f32,
    bbox: [i16; 4],
    long_loca: bool,
}

fn be16(b: &[u8], o: usize) -> u16 {
    b.get(o..o + 2)
        .map_or(0, |x| u16::from_be_bytes([x[0], x[1]]))
}
fn be32(b: &[u8], o: usize) -> u32 {
    b.get(o..o + 4)
        .map_or(0, |x| u32::from_be_bytes([x[0], x[1], x[2], x[3]]))
}

fn find<'a>(t: &'a [Table], tag: &[u8; 4]) -> &'a [u8] {
    t.iter().find(|x| &x.0 == tag).map_or(&[], |x| &x.1)
}

fn parse_cmap(c: &[u8]) -> HashMap<u32, u16> {
    let mut map = HashMap::new();
    let n = be16(c, 2) as usize;
    let subs: Vec<usize> = (0..n).map(|i| be32(c, 8 + 8 * i) as usize).collect();
    // Format 12 covers everything; format 4 is the BMP. Read 4 first so 12 can fill in.
    for want in [4u16, 12] {
        for &off in &subs {
            if be16(c, off) != want {
                continue;
            }
            if want == 12 {
                for g in 0..be32(c, off + 12) as usize {
                    let p = off + 16 + 12 * g;
                    let (s, e, gid) = (be32(c, p), be32(c, p + 4), be32(c, p + 8));
                    for cp in s..=e.min(s + 0xFFFF) {
                        map.insert(cp, (gid + cp - s) as u16);
                    }
                }
            } else {
                let segs = be16(c, off + 6) as usize / 2;
                let ends = off + 14;
                let starts = ends + 2 * segs + 2;
                let deltas = starts + 2 * segs;
                let ranges = deltas + 2 * segs;
                for s in 0..segs {
                    let (st, en) = (be16(c, starts + 2 * s) as u32, be16(c, ends + 2 * s) as u32);
                    let delta = be16(c, deltas + 2 * s);
                    let ro = be16(c, ranges + 2 * s) as usize;
                    for cp in st..=en {
                        if cp == 0xFFFF {
                            continue;
                        }
                        let g = if ro == 0 {
                            (cp as u16).wrapping_add(delta)
                        } else {
                            let g = be16(c, ranges + 2 * s + ro + 2 * (cp - st) as usize);
                            if g == 0 { 0 } else { g.wrapping_add(delta) }
                        };
                        if g != 0 {
                            map.entry(cp).or_insert(g);
                        }
                    }
                }
            }
        }
    }
    map
}

impl Face {
    fn load(woff2: &[u8]) -> Result<Face, Error> {
        let (_, tables) = font::woff2_decode(woff2)?;
        let head = find(&tables, b"head");
        let hhea = find(&tables, b"hhea");
        let hmtx = find(&tables, b"hmtx");
        let n = be16(find(&tables, b"maxp"), 4) as usize;
        let nh = (be16(hhea, 34) as usize).clamp(1, n.max(1));
        let adv = (0..n)
            .map(|i| be16(hmtx, 4 * i.min(nh - 1)))
            .collect::<Vec<_>>();
        let os2 = find(&tables, b"OS/2");
        let upem = be16(head, 18).max(16) as f32;
        let ascent = be16(hhea, 4) as i16 as f32;
        Ok(Face {
            cmap: parse_cmap(find(&tables, b"cmap")),
            adv,
            upem,
            ascent,
            descent: be16(hhea, 6) as i16 as f32,
            cap: if be16(os2, 0) >= 2 {
                be16(os2, 88) as i16 as f32
            } else {
                ascent * 0.7
            },
            bbox: [36, 38, 40, 42].map(|o| be16(head, o) as i16),
            long_loca: be16(head, 50) == 1,
            tables,
        })
    }

    pub(crate) fn gid(&self, c: char) -> u16 {
        self.cmap.get(&(c as u32)).copied().unwrap_or(0)
    }

    pub(crate) fn width(&self, s: &str, size: f32) -> f32 {
        s.chars()
            .map(|c| *self.adv.get(self.gid(c) as usize).unwrap_or(&0) as f32)
            .sum::<f32>()
            * size
            / self.upem
    }

    fn glyph(&self, g: u16) -> &[u8] {
        let (loca, glyf) = (find(&self.tables, b"loca"), find(&self.tables, b"glyf"));
        let at = |i: usize| -> usize {
            if self.long_loca {
                be32(loca, 4 * i) as usize
            } else {
                be16(loca, 2 * i) as usize * 2
            }
        };
        let (a, b) = (at(g as usize), at(g as usize + 1));
        glyf.get(a..b.max(a)).unwrap_or(&[])
    }

    /// The font with every glyph not in `used` emptied (ids stay the same), so it embeds small.
    fn subset(&self, used: &BTreeSet<u16>) -> Vec<u8> {
        let mut keep: BTreeSet<u16> = used.clone();
        keep.insert(0);
        let mut stack: Vec<u16> = keep.iter().copied().collect();
        while let Some(g) = stack.pop() {
            let d = self.glyph(g);
            if d.len() < 10 || (be16(d, 0) as i16) >= 0 {
                continue;
            }
            // A composite glyph: keep the glyphs it is built from.
            let mut p = 10;
            loop {
                let (flags, part) = (be16(d, p), be16(d, p + 2));
                if keep.insert(part) {
                    stack.push(part);
                }
                p += 4 + if flags & 1 != 0 { 4 } else { 2 };
                p += if flags & 8 != 0 {
                    2
                } else if flags & 0x40 != 0 {
                    4
                } else if flags & 0x80 != 0 {
                    8
                } else {
                    0
                };
                if flags & 0x20 == 0 || p >= d.len() {
                    break;
                }
            }
        }
        let n = self.adv.len();
        let (mut glyf, mut loca) = (Vec::new(), Vec::with_capacity(4 * (n + 1)));
        for g in 0..n {
            loca.extend_from_slice(&(glyf.len() as u32).to_be_bytes());
            if keep.contains(&(g as u16)) {
                glyf.extend_from_slice(self.glyph(g as u16));
                while glyf.len() % 4 != 0 {
                    glyf.push(0);
                }
            }
        }
        loca.extend_from_slice(&(glyf.len() as u32).to_be_bytes());
        let drop: [&[u8; 4]; 12] = [
            b"GPOS", b"GSUB", b"GDEF", b"STAT", b"HVAR", b"MVAR", b"gvar", b"fvar", b"avar",
            b"DSIG", b"kern", b"meta",
        ];
        let tables = self
            .tables
            .iter()
            .filter(|t| !drop.contains(&&t.0))
            .map(|t| match &t.0 {
                b"glyf" => (t.0, glyf.clone()),
                b"loca" => (t.0, loca.clone()),
                b"head" => {
                    let mut h = t.1.clone();
                    if h.len() >= 52 {
                        h[50..52].copy_from_slice(&1u16.to_be_bytes());
                    }
                    (t.0, h)
                }
                _ => t.clone(),
            })
            .collect();
        font::write_sfnt(0x0001_0000, tables)
    }
}

/// Inside text, U+E001 switches bold on or off and U+E002 italic (drawn as the upright face slanted).
pub const BOLD: char = '\u{E001}';
pub const ITALIC: char = '\u{E002}';

/// Text cut where its style switches: (bold, italic, text), starting from `bold` and upright.
fn runs(s: &str, bold: bool) -> Vec<(bool, bool, String)> {
    let mut out = vec![(bold, false, String::new())];
    for c in s.chars() {
        let (b, i) = out.last().map(|r| (r.0, r.1)).unwrap_or((bold, false));
        match c {
            BOLD => out.push((!b, i, String::new())),
            ITALIC => out.push((b, !i, String::new())),
            _ => out.last_mut().unwrap().2.push(c),
        }
    }
    out
}

pub(crate) fn faces() -> Result<&'static [Face; 2], Error> {
    static F: OnceLock<Result<[Face; 2], String>> = OnceLock::new();
    F.get_or_init(|| {
        Ok([
            Face::load(INTER[0]).map_err(|e| format!("{e:?}"))?,
            Face::load(INTER[1]).map_err(|e| format!("{e:?}"))?,
        ])
    })
    .as_ref()
    .map_err(|e| Error::Engine(format!("PDF font: {e}")))
}

// ---------- PDF objects ----------

pub(crate) fn deflate(b: &[u8]) -> Vec<u8> {
    let mut z = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::new(6));
    z.write_all(b).expect("writing to memory");
    z.finish().expect("writing to memory")
}

pub(crate) fn stream(dict: &str, data: &[u8]) -> Vec<u8> {
    let mut v = format!("<< {dict} /Length {} >>\nstream\n", data.len()).into_bytes();
    v.extend_from_slice(data);
    v.extend_from_slice(b"\nendstream");
    v
}

/// Text for a PDF string: UTF-16BE in hex, which every reader accepts for any language.
pub(crate) fn pdf_text(s: &str) -> String {
    let mut h = String::from("<FEFF");
    for u in s.encode_utf16() {
        let _ = write!(h, "{u:04X}");
    }
    h.push('>');
    h
}

/// The ToUnicode CMap: glyph ids back to the characters they draw, so text can be copied.
fn to_unicode(used: &BTreeMap<u16, char>) -> String {
    let mut cmap = String::from(
        "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n",
    );
    let pairs: Vec<_> = used.iter().filter(|(g, _)| **g != 0).collect();
    for chunk in pairs.chunks(100) {
        let _ = writeln!(cmap, "{} beginbfchar", chunk.len());
        for (g, c) in chunk {
            let mut u = String::new();
            for x in c.encode_utf16(&mut [0; 2]) {
                let _ = write!(u, "{x:04X}");
            }
            let _ = writeln!(cmap, "<{g:04X}> <{u}>");
        }
        cmap.push_str("endbfchar\n");
    }
    cmap.push_str("endcmap CMapName currentdict /CMap defineresource pop end end");
    cmap
}

/// Embeds Inter (0 regular, 1 semibold) in a lopdf document, subset to the `used` glyphs, as a Type0
/// font with Identity-H: text is shown as 4-digit hex glyph ids.
pub(crate) fn embed_font(
    d: &mut lopdf::Document,
    k: usize,
    used: &BTreeMap<u16, char>,
) -> Result<lopdf::ObjectId, Error> {
    use lopdf::{Object, Stream, dictionary};
    let f = &faces()?[k];
    let s = 1000.0 / f.upem;
    let name = Object::Name(NAMES[k].as_bytes().to_vec());
    let mut w = Vec::new();
    for g in used.keys() {
        w.push(Object::Integer(*g as i64));
        w.push(Object::Array(vec![Object::Integer(
            (*f.adv.get(*g as usize).unwrap_or(&0) as f32 * s).round() as i64,
        )]));
    }
    let program = f.subset(&used.keys().copied().collect());
    let mut file = Stream::new(dictionary! { "Length1" => program.len() as i64 }, program);
    let _ = file.compress();
    let file = d.add_object(file);
    let b = f
        .bbox
        .map(|v| Object::Integer((v as f32 * s).round() as i64));
    let desc = d.add_object(dictionary! {
        "Type" => "FontDescriptor",
        "FontName" => name.clone(),
        "Flags" => 32,
        "FontBBox" => b.to_vec(),
        "ItalicAngle" => 0,
        "Ascent" => (f.ascent * s).round() as i64,
        "Descent" => (f.descent * s).round() as i64,
        "CapHeight" => (f.cap * s).round() as i64,
        "StemV" => if k == 1 { 120 } else { 80 },
        "FontFile2" => file,
    });
    let cid = d.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "CIDFontType2",
        "BaseFont" => name.clone(),
        "CIDSystemInfo" => dictionary! {
            "Registry" => Object::string_literal("Adobe"),
            "Ordering" => Object::string_literal("Identity"),
            "Supplement" => 0,
        },
        "FontDescriptor" => desc,
        "CIDToGIDMap" => "Identity",
        "DW" => 1000,
        "W" => w,
    });
    let mut tu = Stream::new(lopdf::Dictionary::new(), to_unicode(used).into_bytes());
    let _ = tu.compress();
    let tu = d.add_object(tu);
    Ok(d.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type0",
        "BaseFont" => name,
        "Encoding" => "Identity-H",
        "DescendantFonts" => vec![Object::Reference(cid)],
        "ToUnicode" => tu,
    }))
}

/// The five objects of an embedded font, numbered from `first`: Type0, CIDFont, descriptor, file, ToUnicode.
pub(crate) fn font_objects(
    k: usize,
    used: &BTreeMap<u16, char>,
    first: usize,
) -> Result<Vec<Vec<u8>>, Error> {
    let f = &faces()?[k];
    let s = 1000.0 / f.upem;
    let name = NAMES[k];
    let mut w = String::new();
    for g in used.keys() {
        let _ = write!(
            w,
            "{g} [{}] ",
            (*f.adv.get(*g as usize).unwrap_or(&0) as f32 * s).round()
        );
    }
    let program = f.subset(&used.keys().copied().collect());
    let cmap = to_unicode(used);
    let b = f.bbox.map(|v| (v as f32 * s).round());
    Ok(vec![
        format!(
            "<< /Type /Font /Subtype /Type0 /BaseFont /{name} /Encoding /Identity-H /DescendantFonts [{} 0 R] /ToUnicode {} 0 R >>",
            first + 1,
            first + 4
        )
        .into_bytes(),
        format!(
            "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /{name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor {} 0 R /CIDToGIDMap /Identity /DW 1000 /W [{w}] >>",
            first + 2
        )
        .into_bytes(),
        format!(
            "<< /Type /FontDescriptor /FontName /{name} /Flags 32 /FontBBox [{} {} {} {}] /ItalicAngle 0 /Ascent {} /Descent {} /CapHeight {} /StemV {} /FontFile2 {} 0 R >>",
            b[0], b[1], b[2], b[3],
            (f.ascent * s).round(),
            (f.descent * s).round(),
            (f.cap * s).round(),
            if k == 1 { 120 } else { 80 },
            first + 3
        )
        .into_bytes(),
        stream(&format!("/Filter /FlateDecode /Length1 {}", program.len()), &deflate(&program)),
        stream("/Filter /FlateDecode", &deflate(cmap.as_bytes())),
    ])
}

/// `#rrggbb` as PDF colour numbers; anything else is the fallback.
pub(crate) fn rgb(s: &str, or: (f32, f32, f32)) -> (f32, f32, f32) {
    let h = s.trim().trim_start_matches('#');
    if h.len() != 6 || !h.chars().all(|c| c.is_ascii_hexdigit()) {
        return or;
    }
    let v = |i: usize| u8::from_str_radix(&h[i..i + 2], 16).unwrap_or(0) as f32 / 255.0;
    (v(0), v(2), v(4))
}

const INK: (f32, f32, f32) = (0.12, 0.12, 0.13);

struct Img {
    w: u32,
    h: u32,
    /// The XObject (and its soft mask, when the picture has transparency).
    objs: Vec<Vec<u8>>,
}

fn load_image(b64: &str) -> Result<Img, Error> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .map_err(|_| Error::User("A picture in the document couldn't be read.".into()))?;
    let img = crate::image::decode(&bytes)?;
    let (w, h) = (img.width(), img.height());
    if bytes.starts_with(&[0xFF, 0xD8]) && matches!(img, image::DynamicImage::ImageRgb8(_)) {
        return Ok(Img {
            w,
            h,
            objs: vec![stream(
                &format!(
                    "/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode"
                ),
                &bytes,
            )],
        });
    }
    let rgba = img.to_rgba8();
    let alpha = rgba.pixels().any(|p| p[3] < 255);
    let rgb: Vec<u8> = rgba.pixels().flat_map(|p| [p[0], p[1], p[2]]).collect();
    // The soft mask, when there is one, is the object right after the picture (numbered at write time).
    let mut objs = vec![stream(
        &format!(
            "/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode{}",
            if alpha { " /SMask @NEXT" } else { "" }
        ),
        &deflate(&rgb),
    )];
    if alpha {
        let a: Vec<u8> = rgba.pixels().map(|p| p[3]).collect();
        objs.push(stream(
            &format!("/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode"),
            &deflate(&a),
        ));
    }
    Ok(Img { w, h, objs })
}

// ---------- layout ----------

struct Ctx<'a> {
    faces: &'static [Face; 2],
    used: [BTreeMap<u16, char>; 2],
    pages: Vec<String>,
    images: Vec<Img>,
    by_data: HashMap<&'a str, usize>,
    pw: f32,
    ph: f32,
    m: f32,
    y: f32,
}

fn lh(size: f32) -> f32 {
    size * 1.32
}

impl<'a> Ctx<'a> {
    fn bottom(&self) -> f32 {
        self.ph - self.m
    }

    fn new_page(&mut self) -> Result<(), Error> {
        if self.pages.len() >= 3000 {
            return Err(Error::User(
                "The document would be over 3,000 pages.".into(),
            ));
        }
        self.pages.push(String::new());
        self.y = self.m;
        Ok(())
    }

    fn ops(&mut self) -> &mut String {
        self.pages.last_mut().expect("a page")
    }

    /// Width of text that may switch bold and italic on and off inside it.
    fn mixed_width(&self, s: &str, size: f32, bold: bool) -> f32 {
        runs(s, bold)
            .iter()
            .map(|(b, _, t)| self.faces[*b as usize].width(t, size))
            .sum()
    }

    /// Lines no wider than `width`. Each line starts with the style switches still on from the line before, so
    /// it can be drawn on its own.
    fn wrap(&self, text: &str, size: f32, bold: bool, width: f32) -> Vec<String> {
        let mut lines = Vec::new();
        // Switches on at the start of the current line.
        let mut pre = String::new();
        let push = |lines: &mut Vec<String>, pre: &mut String, line: String| {
            let full = format!("{pre}{line}");
            let (mut b, mut i) = (false, false);
            for c in full.chars() {
                match c {
                    BOLD => b = !b,
                    ITALIC => i = !i,
                    _ => {}
                }
            }
            pre.clear();
            if b {
                pre.push(BOLD);
            }
            if i {
                pre.push(ITALIC);
            }
            lines.push(full);
        };
        for para in text.replace('\r', "").replace('\t', "    ").split('\n') {
            let mut line = String::new();
            for word in para.split(' ') {
                let cand = if line.is_empty() {
                    word.to_string()
                } else {
                    format!("{line} {word}")
                };
                if self.mixed_width(&format!("{pre}{cand}"), size, bold) <= width {
                    line = cand;
                    continue;
                }
                if !line.is_empty() {
                    push(&mut lines, &mut pre, std::mem::take(&mut line));
                }
                // A word wider than the column breaks between letters.
                for ch in word.chars() {
                    line.push(ch);
                    if self.mixed_width(&format!("{pre}{line}"), size, bold) > width
                        && line.chars().count() > 1
                    {
                        line.pop();
                        push(&mut lines, &mut pre, std::mem::take(&mut line));
                        line.push(ch);
                    }
                }
            }
            push(&mut lines, &mut pre, line);
        }
        lines
    }

    /// One line of text with its top at `y` (from the top of the page).
    fn line(&mut self, s: &str, x: f32, y: f32, size: f32, bold: bool, color: (f32, f32, f32)) {
        if s.is_empty() {
            return;
        }
        let f0 = &self.faces[bold as usize];
        let base = self.ph - (y + size * 0.055 + size * f0.ascent / f0.upem);
        let (r, g, b) = color;
        let mut out = format!("BT {r:.3} {g:.3} {b:.3} rg");
        let mut cx = x;
        for (bd, it, t) in runs(s, bold) {
            if t.is_empty() {
                continue;
            }
            let k = bd as usize;
            let f = &self.faces[k];
            let mut hex = String::with_capacity(t.len() * 4);
            for c in t.chars() {
                let g = f.gid(c);
                self.used[k].entry(g).or_insert(c);
                let _ = write!(hex, "{g:04X}");
            }
            // Italic is the upright face slanted about 12 degrees.
            let skew = if it { 0.21 } else { 0.0 };
            let _ = write!(
                out,
                " /F{} {size:.2} Tf 1 0 {skew} 1 {cx:.2} {base:.2} Tm <{hex}> Tj",
                k + 1
            );
            cx += f.width(&t, size);
        }
        out.push_str(" ET");
        let _ = writeln!(self.ops(), "{out}");
    }

    fn aligned_x(&self, s: &str, size: f32, bold: bool, x: f32, w: f32, align: &str) -> f32 {
        let tw = self.mixed_width(s, size, bold);
        match align {
            "right" => x + w - tw,
            "center" => x + (w - tw) / 2.0,
            _ => x,
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn rect(&mut self, x: f32, y: f32, w: f32, h: f32, fill: &str, stroke: &str, lw: f32) {
        let fy = self.ph - y - h;
        if !fill.is_empty() {
            let (r, g, b) = rgb(fill, (1.0, 1.0, 1.0));
            let _ = writeln!(
                self.ops(),
                "{r:.3} {g:.3} {b:.3} rg {x:.2} {fy:.2} {w:.2} {h:.2} re f"
            );
        }
        if !stroke.is_empty() {
            let (r, g, b) = rgb(stroke, INK);
            let _ = writeln!(
                self.ops(),
                "{r:.3} {g:.3} {b:.3} RG {lw:.2} w {x:.2} {fy:.2} {w:.2} {h:.2} re S"
            );
        }
    }

    fn hline(&mut self, x: f32, y: f32, w: f32, color: &str, lw: f32) {
        let (r, g, b) = rgb(color, INK);
        let py = self.ph - y;
        let _ = writeln!(
            self.ops(),
            "{r:.3} {g:.3} {b:.3} RG {lw:.2} w {x:.2} {py:.2} m {:.2} {py:.2} l S",
            x + w
        );
    }

    fn image_ix(&mut self, data: &'a str) -> Result<usize, Error> {
        if let Some(&i) = self.by_data.get(data) {
            return Ok(i);
        }
        self.images.push(load_image(data)?);
        self.by_data.insert(data, self.images.len() - 1);
        Ok(self.images.len() - 1)
    }

    fn table_widths(cols: &[Col], w: f32) -> Vec<f32> {
        let total: f32 = cols.iter().map(|c| c.w.max(0.01)).sum();
        cols.iter().map(|c| w * c.w.max(0.01) / total).collect()
    }

    fn row_lines(
        &self,
        cells: &[String],
        widths: &[f32],
        size: f32,
        bold: bool,
    ) -> Vec<Vec<String>> {
        let pad = size * 0.45;
        widths
            .iter()
            .enumerate()
            .map(|(i, cw)| {
                self.wrap(
                    cells.get(i).map_or("", |s| s.as_str()),
                    size,
                    bold,
                    (cw - 2.0 * pad).max(4.0),
                )
            })
            .collect()
    }

    fn row_height(lines: &[Vec<String>], size: f32) -> f32 {
        lines.iter().map(|l| l.len()).max().unwrap_or(1).max(1) as f32 * lh(size) + size * 0.9
    }

    #[allow(clippy::too_many_arguments)]
    fn draw_row(
        &mut self,
        lines: &[Vec<String>],
        cols: &[Col],
        widths: &[f32],
        x: f32,
        y: f32,
        size: f32,
        bold: bool,
        fill: &str,
        under: &str,
    ) -> f32 {
        let h = Self::row_height(lines, size);
        if !fill.is_empty() {
            self.rect(x, y, widths.iter().sum(), h, fill, "", 0.0);
        }
        let pad = size * 0.45;
        let mut cx = x;
        for (i, cw) in widths.iter().enumerate() {
            let align = cols.get(i).map_or("", |c| c.align.as_str());
            for (j, l) in lines[i].iter().enumerate() {
                let lx = self.aligned_x(l, size, bold, cx + pad, cw - 2.0 * pad, align);
                self.line(
                    l,
                    lx,
                    y + size * 0.45 + j as f32 * lh(size),
                    size,
                    bold,
                    INK,
                );
            }
            cx += cw;
        }
        if !under.is_empty() {
            self.hline(x, y + h, widths.iter().sum(), under, 0.5);
        }
        h
    }

    /// A block at (x, y) in a column `w` wide, never split; returns its height. With `draw` false it only measures.
    fn place(&mut self, b: &'a Block, x: f32, w: f32, y: f32, draw: bool) -> Result<f32, Error> {
        Ok(match b {
            Block::Text {
                text,
                size,
                bold,
                color,
                align,
                gap,
            } => {
                let size = size.clamp(4.0, 200.0);
                let lines = self.wrap(text, size, *bold, w);
                if draw {
                    let c = rgb(color, INK);
                    for (i, l) in lines.iter().enumerate() {
                        let lx = self.aligned_x(l, size, *bold, x, w, align);
                        self.line(l, lx, y + i as f32 * lh(size), size, *bold, c);
                    }
                }
                lines.len() as f32 * lh(size) + if *gap < 0.0 { size * 0.5 } else { *gap }
            }
            Block::Table {
                cols,
                head,
                rows,
                size,
                fill,
                lines,
                bold_rows,
            } => {
                let size = size.clamp(4.0, 72.0);
                let widths = Self::table_widths(cols, w);
                let mut h = 0.0;
                if !head.is_empty() {
                    let l = self.row_lines(head, &widths, size, true);
                    h += if draw {
                        self.draw_row(&l, cols, &widths, x, y, size, true, fill, lines)
                    } else {
                        Self::row_height(&l, size)
                    };
                }
                for (i, r) in rows.iter().enumerate() {
                    let bold = bold_rows.contains(&i);
                    let l = self.row_lines(r, &widths, size, bold);
                    h += if draw {
                        self.draw_row(&l, cols, &widths, x, y + h, size, bold, "", lines)
                    } else {
                        Self::row_height(&l, size)
                    };
                }
                h + size * 0.6
            }
            Block::Row {
                cols,
                cells,
                height_mm,
                border,
                fill,
                pad_mm,
                gap_mm,
            } => {
                let pad = pad_mm.clamp(0.0, 50.0) * MM;
                let gap = gap_mm.clamp(0.0, 50.0) * MM;
                let n = cells.len().max(1);
                let inner = (w - 2.0 * pad - gap * (n - 1) as f32).max(10.0);
                let total: f32 = (0..n)
                    .map(|i| cols.get(i).copied().unwrap_or(1.0).max(0.01))
                    .sum();
                let widths: Vec<f32> = (0..n)
                    .map(|i| inner * cols.get(i).copied().unwrap_or(1.0).max(0.01) / total)
                    .collect();
                let mut h = 0.0f32;
                for (i, cell) in cells.iter().enumerate() {
                    let mut ch = 0.0;
                    for blk in cell {
                        ch += self.place(blk, 0.0, widths[i], 0.0, false)?;
                    }
                    h = h.max(ch);
                }
                let h = if *height_mm > 0.0 {
                    height_mm * MM
                } else {
                    h + 2.0 * pad
                };
                if draw {
                    self.rect(x, y, w, h, fill, border, 0.6);
                    let mut cx = x + pad;
                    for (i, cell) in cells.iter().enumerate() {
                        let mut cy = y + pad;
                        for blk in cell {
                            cy += self.place(blk, cx, widths[i], cy, true)?;
                        }
                        cx += widths[i] + gap;
                    }
                }
                h
            }
            Block::Image {
                data,
                width_mm,
                height_mm,
                align,
            } => {
                let i = self.image_ix(data)?;
                let (iw, ih) = (self.images[i].w as f32, self.images[i].h as f32);
                let (mut dw, mut dh) = match (*width_mm > 0.0, *height_mm > 0.0) {
                    (true, true) => (width_mm * MM, height_mm * MM),
                    (true, false) => (width_mm * MM, width_mm * MM * ih / iw),
                    (false, true) => (height_mm * MM * iw / ih, height_mm * MM),
                    _ => (w.min(iw), w.min(iw) * ih / iw),
                };
                if dw > w {
                    dh *= w / dw;
                    dw = w;
                }
                if draw {
                    let dx = match align.as_str() {
                        "right" => x + w - dw,
                        "center" => x + (w - dw) / 2.0,
                        _ => x,
                    };
                    let py = self.ph - y - dh;
                    let _ = writeln!(
                        self.ops(),
                        "q {dw:.2} 0 0 {dh:.2} {dx:.2} {py:.2} cm /Im{i} Do Q"
                    );
                }
                dh + 4.0
            }
            Block::Rule { color, width } => {
                if draw {
                    self.hline(
                        x,
                        y + 4.0,
                        w,
                        if color.is_empty() { "#c8c8c8" } else { color },
                        width.clamp(0.1, 10.0),
                    );
                }
                8.0 + width
            }
            Block::Space { mm } => mm.clamp(0.0, 500.0) * MM,
            Block::Break => 0.0,
            Block::At {
                x_mm,
                y_mm,
                w_mm,
                block,
            } => {
                if matches!(**block, Block::At { .. }) {
                    return Err(Error::User(
                        "A placed block can't hold another placed block.".into(),
                    ));
                }
                if draw {
                    let w = w_mm.clamp(1.0, 2000.0) * MM;
                    self.place(
                        block,
                        x_mm.clamp(-100.0, 2000.0) * MM,
                        w,
                        y_mm.clamp(-100.0, 2000.0) * MM,
                        true,
                    )?;
                }
                0.0
            }
            Block::Shape {
                kind,
                x_mm,
                y_mm,
                w_mm,
                h_mm,
                fill,
                stroke,
                width,
                radius_mm,
            } => {
                if draw {
                    let [x, y] = [x_mm, y_mm].map(|v| v.clamp(-100.0, 2000.0) * MM);
                    let [w, h] = [w_mm, h_mm].map(|v| v.clamp(-2000.0, 2000.0) * MM);
                    self.shape(
                        kind,
                        x,
                        y,
                        w,
                        h,
                        fill,
                        stroke,
                        width.clamp(0.0, 50.0),
                        radius_mm.max(0.0) * MM,
                    );
                }
                0.0
            }
        })
    }

    /// Fills and strokes a rectangle, rounded rectangle, ellipse or line; y runs down from the top.
    #[allow(clippy::too_many_arguments)]
    fn shape(
        &mut self,
        kind: &str,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        fill: &str,
        stroke: &str,
        lw: f32,
        r: f32,
    ) {
        let py = |v: f32| self.ph - v;
        let mut path = String::new();
        match kind {
            "line" => {
                let _ = write!(
                    path,
                    "{x:.2} {:.2} m {:.2} {:.2} l",
                    py(y),
                    x + w,
                    py(y + h)
                );
            }
            "ellipse" => {
                // Four cubic arcs; 0.5523 puts the control points on the circle's tangents.
                let (cx, cy, rx, ry) = (x + w / 2.0, py(y + h / 2.0), w.abs() / 2.0, h.abs() / 2.0);
                let (kx, ky) = (rx * 0.5523, ry * 0.5523);
                let _ = write!(
                    path,
                    "{:.2} {cy:.2} m {:.2} {:.2} {:.2} {:.2} {cx:.2} {:.2} c {:.2} {:.2} {:.2} {:.2} {:.2} {cy:.2} c \
                     {:.2} {:.2} {:.2} {:.2} {cx:.2} {:.2} c {:.2} {:.2} {:.2} {:.2} {:.2} {cy:.2} c h",
                    cx + rx,
                    cx + rx,
                    cy + ky,
                    cx + kx,
                    cy + ry,
                    cy + ry,
                    cx - kx,
                    cy + ry,
                    cx - rx,
                    cy + ky,
                    cx - rx,
                    cx - rx,
                    cy - ky,
                    cx - kx,
                    cy - ry,
                    cy - ry,
                    cx + kx,
                    cy - ry,
                    cx + rx,
                    cy - ky,
                    cx + rx,
                );
            }
            _ => {
                let (w, h) = (w.abs(), h.abs());
                let r = r.min(w / 2.0).min(h / 2.0);
                if r <= 0.0 {
                    let _ = write!(path, "{x:.2} {:.2} {w:.2} {h:.2} re", py(y + h));
                } else {
                    let k = r * 0.4477;
                    let (l, t, rt, b) = (x, py(y), x + w, py(y + h));
                    let _ = write!(
                        path,
                        "{:.2} {t:.2} m {:.2} {t:.2} l {:.2} {t:.2} {rt:.2} {:.2} {rt:.2} {:.2} c {rt:.2} {:.2} l \
                         {rt:.2} {:.2} {:.2} {b:.2} {:.2} {b:.2} c {:.2} {b:.2} l {:.2} {b:.2} {l:.2} {:.2} {l:.2} {:.2} c \
                         {l:.2} {:.2} l {l:.2} {:.2} {:.2} {t:.2} {:.2} {t:.2} c h",
                        l + r,
                        rt - r,
                        rt - k,
                        t - k,
                        t - r,
                        b + r,
                        b + k,
                        rt - k,
                        rt - r,
                        l + r,
                        l + k,
                        b + k,
                        b + r,
                        t - r,
                        t - k,
                        l + k,
                        l + r,
                    );
                }
            }
        }
        let has_fill = !fill.is_empty() && kind != "line";
        let has_stroke = !stroke.is_empty() && lw > 0.0;
        if !has_fill && !has_stroke {
            return;
        }
        let mut op = String::from("q ");
        if has_fill {
            let (r, g, b) = rgb(fill, (1.0, 1.0, 1.0));
            let _ = write!(op, "{r:.3} {g:.3} {b:.3} rg ");
        }
        if has_stroke {
            let (r, g, b) = rgb(stroke, INK);
            let _ = write!(op, "{r:.3} {g:.3} {b:.3} RG {lw:.2} w 1 J ");
        }
        let paint = match (has_fill, has_stroke) {
            (true, true) => "B",
            (true, false) => "f",
            _ => "S",
        };
        let _ = writeln!(self.ops(), "{op}{path} {paint} Q");
    }

    /// Top-level flow: text and tables split across pages line by line and row by row.
    fn flow(&mut self, b: &'a Block) -> Result<(), Error> {
        let (x, w) = (self.m, self.pw - 2.0 * self.m);
        match b {
            Block::Break => self.new_page()?,
            Block::Text {
                text,
                size,
                bold,
                color,
                align,
                gap,
            } => {
                let size = size.clamp(4.0, 200.0);
                let c = rgb(color, INK);
                for l in self.wrap(text, size, *bold, w) {
                    if self.y + lh(size) > self.bottom() && self.y > self.m {
                        self.new_page()?;
                    }
                    let lx = self.aligned_x(&l, size, *bold, x, w, align);
                    self.line(&l, lx, self.y, size, *bold, c);
                    self.y += lh(size);
                }
                self.y += if *gap < 0.0 { size * 0.5 } else { *gap };
            }
            Block::Table {
                cols,
                head,
                rows,
                size,
                fill,
                lines,
                bold_rows,
            } => {
                let size = size.clamp(4.0, 72.0);
                let widths = Self::table_widths(cols, w);
                let hl = if head.is_empty() {
                    None
                } else {
                    Some(self.row_lines(head, &widths, size, true))
                };
                let head_h = hl.as_ref().map_or(0.0, |l| Self::row_height(l, size));
                let mut need_head = hl.is_some();
                for (i, r) in rows.iter().enumerate() {
                    let bold = bold_rows.contains(&i);
                    let l = self.row_lines(r, &widths, size, bold);
                    let h = Self::row_height(&l, size) + if need_head { head_h } else { 0.0 };
                    if self.y + h > self.bottom() && self.y > self.m {
                        self.new_page()?;
                        need_head = hl.is_some();
                    }
                    if need_head {
                        let hl = hl.clone().unwrap_or_default();
                        self.y +=
                            self.draw_row(&hl, cols, &widths, x, self.y, size, true, fill, lines);
                        need_head = false;
                    }
                    self.y += self.draw_row(&l, cols, &widths, x, self.y, size, bold, "", lines);
                }
                if let (true, Some(hl)) = (rows.is_empty(), hl) {
                    self.y += self.draw_row(&hl, cols, &widths, x, self.y, size, true, fill, lines);
                }
                self.y += size * 0.6;
            }
            other => {
                let h = self.place(other, x, w, self.y, false)?;
                if self.y + h > self.bottom() && self.y > self.m {
                    self.new_page()?;
                }
                let y = self.y;
                self.place(other, x, w, y, true)?;
                self.y += h;
            }
        }
        Ok(())
    }
}

/// Lays the document out and writes the PDF.
pub fn render(doc: &Doc) -> Result<Vec<u8>, Error> {
    let (pw, ph) = page_size(&doc.page, doc.landscape)?;
    let m = doc.margin_mm.clamp(0.0, pw.min(ph) / MM / 3.0) * MM;
    let mut c = Ctx {
        faces: faces()?,
        used: [BTreeMap::new(), BTreeMap::new()],
        pages: Vec::new(),
        images: Vec::new(),
        by_data: HashMap::new(),
        pw,
        ph,
        m,
        y: m,
    };
    c.new_page()?;
    let bg = if doc.background.trim().is_empty() {
        None
    } else {
        Some(c.image_ix(&doc.background)?)
    };
    for b in &doc.blocks {
        c.flow(b)?;
    }
    let n = c.pages.len();
    // Footer, frame and background go on every page once the page count is known.
    for p in 0..n {
        let mut under = String::new();
        if let Some(i) = bg {
            let _ = writeln!(under, "q {pw:.2} 0 0 {ph:.2} 0 0 cm /Im{i} Do Q");
        }
        let body = std::mem::replace(&mut c.pages[p], under);
        c.pages[p].push_str(&body);
        let last = c.pages.len() - 1;
        c.pages.swap(p, last);
        if !doc.border.trim().is_empty() {
            let inset = m * 0.5;
            c.rect(
                inset,
                inset,
                pw - 2.0 * inset,
                ph - 2.0 * inset,
                "",
                &doc.border,
                1.6,
            );
            c.rect(
                inset + 4.0,
                inset + 4.0,
                pw - 2.0 * inset - 8.0,
                ph - 2.0 * inset - 8.0,
                "",
                &doc.border,
                0.5,
            );
        }
        if !doc.footer.trim().is_empty() {
            let t = doc
                .footer
                .replace("{page}", &(p + 1).to_string())
                .replace("{pages}", &n.to_string());
            let lx = c.aligned_x(&t, 8.0, false, m, pw - 2.0 * m, "center");
            c.line(&t, lx, ph - m * 0.5 - 4.0, 8.0, false, (0.42, 0.42, 0.44));
        }
        c.pages.swap(p, last);
    }
    write_pdf(&c.pages, &c.images, &c.used, pw, ph, &doc.title)
}

fn write_pdf(
    pages: &[String],
    images: &[Img],
    used: &[BTreeMap<u16, char>; 2],
    pw: f32,
    ph: f32,
    title: &str,
) -> Result<Vec<u8>, Error> {
    // 1 catalog, 2 page tree, 3 info, then fonts, pictures and pages.
    let mut objs: Vec<Vec<u8>> = vec![Vec::new(), Vec::new(), Vec::new()];
    let mut font_ref = [0usize; 2];
    for k in 0..2 {
        if !used[k].is_empty() {
            font_ref[k] = objs.len() + 1;
            let first = objs.len() + 1;
            objs.extend(font_objects(k, &used[k], first)?);
        }
    }
    let mut img_ref = Vec::new();
    for im in images {
        let id = objs.len() + 1;
        img_ref.push(id);
        // The soft-mask reference is patched in place (the dictionary is ASCII at the start of the stream).
        let mut first = im.objs[0].clone();
        if let Some(p) = find_bytes(&first, b"@NEXT") {
            first.splice(p..p + 5, format!("{} 0 R", id + 1).into_bytes());
        }
        objs.push(first);
        objs.extend(im.objs.iter().skip(1).cloned());
    }
    let mut res = String::from("<< /Font << ");
    for (k, r) in font_ref.iter().enumerate() {
        if *r > 0 {
            let _ = write!(res, "/F{} {r} 0 R ", k + 1);
        }
    }
    res.push_str(">> /XObject << ");
    for (i, r) in img_ref.iter().enumerate() {
        let _ = write!(res, "/Im{i} {r} 0 R ");
    }
    res.push_str(">> >>");
    let mut kids = Vec::new();
    for p in pages {
        let id = objs.len() + 1;
        kids.push(format!("{id} 0 R"));
        objs.push(format!("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {pw:.2} {ph:.2}] /Resources {res} /Contents {} 0 R >>", id + 1).into_bytes());
        objs.push(stream("/Filter /FlateDecode", &deflate(p.as_bytes())));
    }
    objs[0] = b"<< /Type /Catalog /Pages 2 0 R >>".to_vec();
    objs[1] = format!(
        "<< /Type /Pages /Count {} /Kids [{}] >>",
        pages.len(),
        kids.join(" ")
    )
    .into_bytes();
    let title = if title.trim().is_empty() {
        String::new()
    } else {
        format!("/Title {} ", pdf_text(title.trim()))
    };
    objs[2] = format!("<< {title}/Producer (Ultimate Tool Kit) /Creator (Ultimate Tool Kit) >>")
        .into_bytes();
    Ok(assemble(&objs, 3))
}

pub(crate) fn find_bytes(h: &[u8], n: &[u8]) -> Option<usize> {
    h.windows(n.len()).position(|w| w == n)
}

/// Objects numbered 1.. in order, an xref table and a trailer with /Root 1 and /Info `info`.
pub(crate) fn assemble(objs: &[Vec<u8>], info: usize) -> Vec<u8> {
    let mut out: Vec<u8> = b"%PDF-1.7\n%\xE2\xE3\xCF\xD3\n".to_vec();
    let mut offsets = Vec::with_capacity(objs.len());
    for (i, o) in objs.iter().enumerate() {
        offsets.push(out.len());
        out.extend_from_slice(format!("{} 0 obj\n", i + 1).as_bytes());
        out.extend_from_slice(o);
        out.extend_from_slice(b"\nendobj\n");
    }
    let xref = out.len();
    out.extend_from_slice(format!("xref\n0 {}\n0000000000 65535 f \n", objs.len() + 1).as_bytes());
    for o in offsets {
        out.extend_from_slice(format!("{o:010} 00000 n \n").as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R /Info {info} 0 R >>\nstartxref\n{xref}\n%%EOF\n",
            objs.len() + 1
        )
        .as_bytes(),
    );
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doc(blocks: serde_json::Value) -> Doc {
        serde_json::from_value(serde_json::json!({ "blocks": blocks, "footer": "Page {page} of {pages}", "title": "Test" })).unwrap()
    }

    #[test]
    fn fonts_load_and_measure() {
        let f = &faces().unwrap()[0];
        assert!(f.gid('A') > 0 && f.gid('₹') > 0 && f.gid('é') > 0);
        let (a, b) = (f.width("iiii", 10.0), f.width("WWWW", 10.0));
        assert!(a > 5.0 && b > a * 2.0, "{a} {b}");
    }

    #[test]
    fn text_and_tables_flow_onto_new_pages_with_the_text_inside() {
        let rows: Vec<Vec<String>> = (0..120)
            .map(|i| vec![format!("Item {i}"), "2".into(), format!("₹{}.00", i * 10)])
            .collect();
        let d = doc(serde_json::json!([
            { "type": "text", "text": "Invoice INV-0042", "size": 20, "bold": true },
            { "type": "row", "cols": [1, 1], "cells": [[{ "type": "text", "text": "Seller\nMG Road" }], [{ "type": "text", "text": "Due 1 May", "align": "right" }]] },
            { "type": "table", "cols": [{ "w": 3 }, { "w": 1, "align": "right" }, { "w": 1, "align": "right" }], "head": ["Item", "Qty", "Amount"], "rows": rows, "fill": "#eeeeee", "lines": "#dddddd" },
            { "type": "rule" },
            { "type": "text", "text": "Thank you", "align": "center" }
        ]));
        let pdf = render(&d).unwrap();
        if let Ok(p) = std::env::var("DOC_DUMP") {
            std::fs::write(p, &pdf).unwrap();
        }
        assert!(pdf.starts_with(b"%PDF-1.7") && pdf.ends_with(b"%%EOF\n"));
        let s = String::from_utf8_lossy(&pdf);
        let count: usize = s
            .split("/Type /Pages /Count ")
            .nth(1)
            .unwrap()
            .split(' ')
            .next()
            .unwrap()
            .parse()
            .unwrap();
        assert!(count >= 3, "pages {count}");
        assert!(
            s.contains("/FontFile2") && s.contains("/ToUnicode") && s.contains("Inter-SemiBold")
        );
        // Embedded subsets stay small.
        assert!(pdf.len() < 120_000, "{} bytes", pdf.len());
    }

    /// Renders the doc in $DOC_JSON to $DOC_DUMP (a check by eye of what the app sends); does nothing otherwise.
    #[test]
    fn render_doc_from_env() {
        if let (Ok(src), Ok(out)) = (std::env::var("DOC_JSON"), std::env::var("DOC_DUMP")) {
            let d: Doc = serde_json::from_str(&std::fs::read_to_string(src).unwrap()).unwrap();
            std::fs::write(out, render(&d).unwrap()).unwrap();
        }
    }

    #[test]
    fn placed_blocks_and_shapes_draw_without_moving_the_flow() {
        let d = doc(serde_json::json!([
            { "type": "shape", "xMm": 0, "yMm": 0, "wMm": 85, "hMm": 55, "fill": "#2b4c7e", "radiusMm": 3 },
            { "type": "shape", "kind": "ellipse", "xMm": 5, "yMm": 5, "wMm": 10, "hMm": 10, "stroke": "#ffffff" },
            { "type": "shape", "kind": "line", "xMm": 5, "yMm": 40, "wMm": 70, "hMm": 0, "stroke": "#ffffff" },
            { "type": "at", "xMm": 10, "yMm": 20, "wMm": 65, "block": { "type": "text", "text": "Asha Verma", "size": 14, "bold": true, "align": "center" } },
            { "type": "text", "text": "flow" }
        ]));
        let pdf = render(&d).unwrap();
        let s = String::from_utf8_lossy(&pdf);
        assert!(s.contains("/Count 1"));
        let nested = doc(serde_json::json!([
            { "type": "at", "xMm": 0, "yMm": 0, "wMm": 10, "block": { "type": "at", "xMm": 0, "yMm": 0, "wMm": 10, "block": { "type": "break" } } }
        ]));
        assert!(matches!(render(&nested), Err(Error::User(_))));
    }

    #[test]
    fn bad_input_is_a_user_error() {
        let mut d = doc(serde_json::json!([{ "type": "image", "data": "not base64!" }]));
        assert!(matches!(render(&d), Err(Error::User(_))));
        d.page = "nonsense".into();
        assert!(matches!(render(&d), Err(Error::User(_))));
    }
}
