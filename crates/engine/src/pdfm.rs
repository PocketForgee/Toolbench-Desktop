//! Marks on pages: text stamps (watermarks, page numbers, headers and footers, dates, Bates numbers)
//! set in Inter; a letterhead page laid under or over; watermarks taken off; secure redaction;
//! text compare; and the bookmark list as editable text.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::fmt::Write as _;

use lopdf::content::{Content, Operation};
use lopdf::{Dictionary, Document, Object, ObjectId, Stream, dictionary};
use serde::Deserialize;

use crate::Error;
use crate::pdf::{
    Copier, MM, Mat, Op, Out, as_form, cm, lo, load, page_box, parse_pages, pdf_name, pdf_string,
    place, rotation, save, seen, seen_size, stem, user, with_pdfium,
};
use crate::pdfx::add_resource;

const PDF: &str = "application/pdf";

/// One piece of text to set on pages. `text` may hold {page}, {pages} and {file}, and line breaks.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mark {
    pub text: String,
    /// tl, tc, tr, ml, c, mr, bl, bc, br: the corner, edge or middle of the page as it's seen.
    #[serde(default = "middle")]
    pub at: String,
    #[serde(default = "twelve")]
    pub size: f32,
    #[serde(default)]
    pub color: String,
    #[serde(default = "full")]
    pub opacity: f32,
    #[serde(default)]
    pub angle: f32,
    /// Behind the page's own content.
    #[serde(default)]
    pub under: bool,
    #[serde(default)]
    pub bold: bool,
    /// Gap to the page edge, mm.
    #[serde(default = "ten")]
    pub margin: f32,
    /// Repeated over the whole page.
    #[serde(default)]
    pub tile: bool,
    /// watermark, header or footer: tagged so readers and Remove Watermark can tell it apart.
    #[serde(default)]
    pub role: String,
}

fn middle() -> String {
    "c".into()
}
fn twelve() -> f32 {
    12.0
}
fn full() -> f32 {
    1.0
}
fn ten() -> f32 {
    10.0
}

fn invert(m: Mat) -> Mat {
    let det = m[0] * m[3] - m[1] * m[2];
    let (a, b, c, d) = (m[3] / det, -m[1] / det, -m[2] / det, m[0] / det);
    [a, b, c, d, -(m[4] * a + m[5] * c), -(m[4] * b + m[5] * d)]
}

/// Drawing in the page as it's seen: the transform from there to page space.
fn seen_to_page(d: &Document, id: ObjectId) -> Mat {
    invert(seen(page_box(d, id), rotation(d, id)))
}

fn hex(
    face: &crate::doc::Face,
    s: &str,
    used: &mut BTreeMap<u16, char>,
    missing: &mut HashSet<char>,
) -> String {
    let mut h = String::with_capacity(s.len() * 4);
    for c in s.chars() {
        let g = face.gid(c);
        if g == 0 && !c.is_whitespace() {
            missing.insert(c);
        }
        used.insert(g, c);
        let _ = write!(h, "{g:04X}");
    }
    h
}

/// The drawing for one mark on a page `w` × `h` (as seen): returns the content and whether it's bold.
fn draw_mark(
    m: &Mark,
    text: &str,
    (w, h): (f32, f32),
    gs: &str,
    used: &mut [BTreeMap<u16, char>; 2],
    missing: &mut HashSet<char>,
) -> Result<String, Error> {
    let k = usize::from(m.bold);
    let face = &crate::doc::faces()?[k];
    let size = m.size.clamp(4.0, 400.0);
    let lines: Vec<&str> = text.lines().collect();
    if lines.is_empty() {
        return Ok(String::new());
    }
    let lh = size * 1.25;
    let widths: Vec<f32> = lines.iter().map(|l| face.width(l, size)).collect();
    let bw = widths.iter().copied().fold(0.0, f32::max);
    let bh = lh * (lines.len() - 1) as f32 + size;
    let mg = m.margin.clamp(0.0, 100.0) * MM;
    let at = m.at.as_str();
    let cx = match at.chars().last() {
        Some('l') => mg + bw / 2.0,
        Some('r') => w - mg - bw / 2.0,
        _ => w / 2.0,
    };
    let cy = match at.chars().next() {
        Some('t') => h - mg - bh / 2.0,
        Some('b') => mg + bh / 2.0,
        _ => h / 2.0,
    };
    let (r, g, b) = crate::doc::rgb(&m.color, (0.0, 0.0, 0.0));
    let (s, c) = m.angle.to_radians().sin_cos();
    let mut body = String::new();
    for (i, (line, lw)) in lines.iter().zip(&widths).enumerate() {
        let x = match at.chars().last() {
            Some('l') if !m.tile => -bw / 2.0,
            Some('r') if !m.tile => bw / 2.0 - lw,
            _ => -lw / 2.0,
        };
        let y = bh / 2.0 - size * 0.78 - i as f32 * lh;
        let _ = write!(
            body,
            "BT /UtkF{k} {size:.2} Tf {x:.2} {y:.2} Td <{}> Tj ET ",
            hex(face, line, &mut used[k], missing)
        );
    }
    let centres: Vec<(f32, f32)> = if m.tile {
        let (sx, sy) = ((bw * 1.5).max(size * 4.0), (bh * 4.0).max(size * 4.0));
        let mut v = Vec::new();
        let mut row = 0;
        let mut y = sy / 2.0;
        while y < h + sy {
            let mut x = if row % 2 == 0 { sx / 2.0 } else { 0.0 };
            while x < w + sx {
                v.push((x, y));
                x += sx;
            }
            y += sy;
            row += 1;
        }
        v
    } else {
        vec![(cx, cy)]
    };
    let mut out = format!("q /{gs} gs {r:.3} {g:.3} {b:.3} rg ");
    for (x, y) in centres {
        let _ = write!(
            out,
            "q {c:.4} {s:.4} {:.4} {c:.4} {x:.2} {y:.2} cm {body}Q ",
            -s
        );
    }
    out.push_str("Q\n");
    Ok(out)
}

/// A page with its drawing under and over its content and the opacities they use.
type Drawn = (ObjectId, String, String, Vec<(String, f32)>);

/// Sets marks on pages: `plan` lists each page with its marks and their texts.
fn stamp(
    d: &mut Document,
    plan: &[(ObjectId, Vec<(&Mark, String)>)],
) -> Result<HashSet<char>, Error> {
    let mut used = [BTreeMap::new(), BTreeMap::new()];
    let mut missing = HashSet::new();
    let mut drawn: Vec<Drawn> = Vec::new();
    for (id, marks) in plan {
        let (w, h) = seen_size(d, *id);
        let to_page = cm(seen_to_page(d, *id));
        let (mut under, mut over, mut alphas) = (String::new(), String::new(), Vec::new());
        for (k, (m, text)) in marks.iter().enumerate() {
            let gs = format!("UtkA{k}");
            alphas.push((gs.clone(), m.opacity.clamp(0.02, 1.0)));
            let mut part = draw_mark(m, text, (w, h), &gs, &mut used, &mut missing)?;
            let sub = match m.role.as_str() {
                "watermark" => Some("Watermark"),
                "header" => Some("Header"),
                "footer" => Some("Footer"),
                _ => None,
            };
            if let Some(sub) = sub {
                part = format!("/Artifact <</Type /Pagination /Subtype /{sub}>> BDC {part}EMC\n");
            }
            let to = if m.under { &mut under } else { &mut over };
            let _ = writeln!(to, "q {to_page} {part}Q");
        }
        drawn.push((*id, under, over, alphas));
    }
    let fonts: Vec<Option<ObjectId>> = used
        .iter()
        .enumerate()
        .map(|(k, u)| {
            (!u.is_empty())
                .then(|| crate::doc::embed_font(d, k, u))
                .transpose()
        })
        .collect::<Result<_, _>>()?;
    for (id, under, over, alphas) in drawn {
        for (k, f) in fonts.iter().enumerate() {
            if let Some(f) = f {
                add_resource(d, id, "Font", &format!("UtkF{k}"), Object::Reference(*f))?;
            }
        }
        for (gs, a) in alphas {
            add_resource(
                d,
                id,
                "ExtGState",
                &gs,
                dictionary! { "Type" => "ExtGState", "ca" => a, "CA" => a }.into(),
            )?;
        }
        crate::pdf::wrap_content(d, id, &format!("{under}q\n"), &format!("\nQ\n{over}"))?;
    }
    Ok(missing)
}

fn missing_note(m: &HashSet<char>) -> Option<String> {
    if m.is_empty() {
        return None;
    }
    let mut v: Vec<char> = m.iter().copied().collect();
    v.sort();
    Some(format!(
        "These characters aren't in the app's font and show as boxes: {}",
        v.into_iter().take(20).collect::<String>()
    ))
}

fn fill(t: &str, page: u64, pages: u64, file: &str) -> String {
    t.replace("{page}", &page.to_string())
        .replace("{pages}", &pages.to_string())
        .replace("{file}", file)
}

// ---------- overlay ----------

/// Lays page 1 of `top` (or its page k for page k, when it has as many) under or over every page.
fn overlay(
    doc: &mut Document,
    top: &Document,
    under: bool,
    first_only: bool,
) -> Result<usize, Error> {
    let (root, ids) = crate::pdf::flatten(doc)?;
    let src: Vec<ObjectId> = top.get_pages().values().copied().collect();
    let mut copier = Copier::new(top);
    let mut forms = HashMap::new();
    let mut n = 0;
    for (i, id) in ids.iter().enumerate() {
        if first_only && i > 0 {
            break;
        }
        let k = if src.len() == ids.len() { i } else { 0 };
        let form = match forms.get(&k) {
            Some(f) => *f,
            None => {
                let copied = copier.page(doc, src[k], root)?;
                let f = as_form(doc, copied)?;
                doc.objects.remove(&copied);
                forms.insert(k, f);
                f
            }
        };
        let (fid, b, rot) = form;
        let (w, h) = seen_size(doc, *id);
        let mut c = String::new();
        place(&mut c, "UtkLetterhead", b, rot, [0.0, 0.0, w, h], false);
        add_resource(doc, *id, "XObject", "UtkLetterhead", Object::Reference(fid))?;
        let draw = format!("q {} {c}Q\n", cm(seen_to_page(doc, *id)));
        if under {
            crate::pdf::wrap_content(doc, *id, &format!("{draw}q\n"), "\nQ\n")?;
        } else {
            crate::pdf::wrap_content(doc, *id, "q\n", &format!("\nQ\n{draw}"))?;
        }
        n += 1;
    }
    Ok(n)
}

// ---------- removing watermarks ----------

fn is_watermark_props(d: &Document, o: &Object, props: Option<&Dictionary>) -> bool {
    let dict = match o {
        Object::Dictionary(x) => Some(x.clone()),
        Object::Name(n) => props.and_then(|p| p.get(n).ok()).and_then(|x| match x {
            Object::Reference(r) => d.get_dictionary(*r).ok().cloned(),
            Object::Dictionary(x) => Some(x.clone()),
            _ => None,
        }),
        _ => None,
    };
    dict.is_some_and(|x| x.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Watermark"))
}

/// Acrobat marks its watermark forms with PieceInfo › ADBE_CompoundType › Private = Watermark.
fn is_watermark_form(d: &Document, id: ObjectId) -> bool {
    let Ok(s) = d.get_object(id).and_then(Object::as_stream) else {
        return false;
    };
    let Ok(pi) = s.dict.get_deref(b"PieceInfo", d).and_then(Object::as_dict) else {
        return false;
    };
    pi.iter().any(|(_, v)| {
        let v = match v {
            Object::Reference(r) => d.get_object(*r).ok(),
            v => Some(v),
        };
        v.and_then(|v| v.as_dict().ok())
            .and_then(|x| x.get(b"Private").ok())
            .and_then(|p| p.as_name().ok())
            == Some(b"Watermark")
    })
}

fn resources(d: &Document, id: ObjectId) -> Dictionary {
    match d
        .get_dictionary(id)
        .ok()
        .and_then(|p| p.get(b"Resources").ok())
    {
        Some(Object::Reference(r)) => d.get_dictionary(*r).cloned().unwrap_or_default(),
        Some(Object::Dictionary(x)) => x.clone(),
        _ => Dictionary::new(),
    }
}

fn sub_dict(d: &Document, res: &Dictionary, key: &[u8]) -> Dictionary {
    match res.get(key) {
        Ok(Object::Reference(r)) => d.get_dictionary(*r).cloned().unwrap_or_default(),
        Ok(Object::Dictionary(x)) => x.clone(),
        _ => Dictionary::new(),
    }
}

/// The text shown between BT and ET, as best lopdf can decode it.
fn shown(d: &Document, ops: &[Operation], fonts: &Dictionary) -> String {
    let mut enc = None;
    let mut out = String::new();
    for op in ops {
        match op.operator.as_str() {
            "Tf" => {
                enc = op
                    .operands
                    .first()
                    .and_then(|n| n.as_name().ok())
                    .and_then(|n| {
                        let f = match fonts.get(n).ok()? {
                            Object::Reference(r) => d.get_dictionary(*r).ok()?,
                            Object::Dictionary(x) => x,
                            _ => return None,
                        };
                        f.get_font_encoding(d).ok()
                    });
            }
            "Tj" | "'" | "\"" | "TJ" => {
                let mut bytes = Vec::new();
                for o in &op.operands {
                    match o {
                        Object::String(b, _) => bytes.push(b.clone()),
                        Object::Array(a) => bytes
                            .extend(a.iter().filter_map(|x| x.as_str().ok().map(<[u8]>::to_vec))),
                        _ => {}
                    }
                }
                for b in bytes {
                    match &enc {
                        Some(e) => out.push_str(&Document::decode_text(e, &b).unwrap_or_default()),
                        None => out.extend(b.iter().map(|c| *c as char)),
                    }
                }
            }
            _ => {}
        }
    }
    out
}

fn squash(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_whitespace())
        .flat_map(char::to_lowercase)
        .collect()
}

/// Drops watermark marked content, watermark forms and, when `text` is given, text blocks showing it.
fn clean_ops(
    d: &Document,
    ops: Vec<Operation>,
    res: &Dictionary,
    text: &str,
    gone: &mut usize,
) -> Vec<Operation> {
    let props = sub_dict(d, res, b"Properties");
    let xo = sub_dict(d, res, b"XObject");
    let fonts = sub_dict(d, res, b"Font");
    let want = squash(text);
    let mut out = Vec::with_capacity(ops.len());
    let mut i = 0;
    while i < ops.len() {
        let op = &ops[i];
        // Marked content tagged as a watermark: skip to its EMC.
        if op.operator == "BDC"
            && op.operands.first().and_then(|o| o.as_name().ok()) == Some(b"Artifact")
            && op
                .operands
                .get(1)
                .is_some_and(|p| is_watermark_props(d, p, Some(&props)))
        {
            let mut depth = 0;
            while i < ops.len() {
                match ops[i].operator.as_str() {
                    "BDC" | "BMC" => depth += 1,
                    "EMC" => {
                        depth -= 1;
                        if depth == 0 {
                            break;
                        }
                    }
                    _ => {}
                }
                i += 1;
            }
            *gone += 1;
            i += 1;
            continue;
        }
        if op.operator == "Do"
            && let Some(Ok(Object::Reference(r))) = op
                .operands
                .first()
                .and_then(|n| n.as_name().ok())
                .map(|n| xo.get(n))
            && is_watermark_form(d, *r)
        {
            *gone += 1;
            i += 1;
            continue;
        }
        if op.operator == "BT" && !want.is_empty() {
            let end = ops[i..]
                .iter()
                .position(|o| o.operator == "ET")
                .map(|p| i + p)
                .unwrap_or(ops.len() - 1);
            if squash(&shown(d, &ops[i..=end], &fonts)).contains(&want) {
                *gone += 1;
                i = end + 1;
                continue;
            }
        }
        out.push(op.clone());
        i += 1;
    }
    out
}

fn unwatermark(d: &mut Document, text: &str) -> Result<usize, Error> {
    let mut gone = 0;
    let pages: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let mut forms_done = HashSet::new();
    for id in pages {
        // Watermark annotations.
        if let Ok(Object::Array(a)) = d.get_dictionary(id).map_err(lo)?.get(b"Annots").cloned() {
            let keep: Vec<Object> = a
                .iter()
                .filter(|o| {
                    let w = o
                        .as_reference()
                        .ok()
                        .and_then(|r| d.get_dictionary(r).ok())
                        .and_then(|x| x.get(b"Subtype").ok())
                        .and_then(|s| s.as_name().ok())
                        == Some(b"Watermark");
                    gone += usize::from(w);
                    !w
                })
                .cloned()
                .collect();
            d.get_dictionary_mut(id).map_err(lo)?.set("Annots", keep);
        }
        let res = resources(d, id);
        let Ok(c) = d.get_and_decode_page_content(id) else {
            continue;
        };
        let before = gone;
        let ops = clean_ops(d, c.operations, &res, text, &mut gone);
        if gone > before {
            let bytes = Content { operations: ops }.encode().map_err(lo)?;
            d.change_page_content(id, bytes).map_err(lo)?;
        }
        // Text inside the page's forms.
        if !text.trim().is_empty() {
            for (_, v) in sub_dict(d, &res, b"XObject").iter() {
                let Ok(r) = v.as_reference() else { continue };
                if !forms_done.insert(r) {
                    continue;
                }
                let Ok(s) = d.get_object(r).and_then(Object::as_stream) else {
                    continue;
                };
                if s.dict.get(b"Subtype").and_then(Object::as_name).ok() != Some(b"Form") {
                    continue;
                }
                let fres = match s.dict.get(b"Resources") {
                    Ok(Object::Reference(x)) => d.get_dictionary(*x).cloned().unwrap_or_default(),
                    Ok(Object::Dictionary(x)) => x.clone(),
                    _ => res.clone(),
                };
                let Ok(data) = s
                    .decompressed_content()
                    .or_else(|_| Ok::<_, lopdf::Error>(s.content.clone()))
                else {
                    continue;
                };
                let Ok(c) = Content::decode(&data) else {
                    continue;
                };
                let before = gone;
                let ops = clean_ops(d, c.operations, &fres, text, &mut gone);
                if gone > before {
                    let bytes = Content { operations: ops }.encode().map_err(lo)?;
                    let s = d
                        .get_object_mut(r)
                        .map_err(lo)?
                        .as_stream_mut()
                        .map_err(lo)?;
                    s.dict.remove(b"Filter");
                    s.dict.remove(b"DecodeParms");
                    s.set_content(bytes);
                    let _ = s.compress();
                }
            }
        }
    }
    Ok(gone)
}

// ---------- redaction ----------

struct Ch {
    c: char,
    b: [f32; 4],
}

fn email_spans(s: &[char]) -> Vec<(usize, usize)> {
    let mut v = Vec::new();
    let mut i = 0;
    while i < s.len() {
        if s[i] == '@' {
            let ok = |c: char| c.is_alphanumeric() || "._%+-".contains(c);
            let mut a = i;
            while a > 0 && ok(s[a - 1]) {
                a -= 1;
            }
            let mut z = i + 1;
            while z < s.len() && (s[z].is_alphanumeric() || s[z] == '.' || s[z] == '-') {
                z += 1;
            }
            while z > i + 1 && s[z - 1] == '.' {
                z -= 1;
            }
            if a < i && s[i + 1..z].contains(&'.') {
                v.push((a, z));
            }
            i = z.max(i + 1);
        } else {
            i += 1;
        }
    }
    v
}

/// Runs of digits, with spaces, dashes, dots, brackets or a leading +, holding at least `min` digits.
fn digit_spans(s: &[char], min: usize) -> Vec<(usize, usize)> {
    let mut v = Vec::new();
    let mut i = 0;
    while i < s.len() {
        if s[i].is_ascii_digit()
            || (s[i] == '+' || s[i] == '(') && s.get(i + 1).is_some_and(|c| c.is_ascii_digit())
        {
            let mut z = i;
            let mut last = i;
            let mut n = 0;
            while z < s.len() && (s[z].is_ascii_digit() || " -.()+".contains(s[z])) {
                if s[z].is_ascii_digit() {
                    n += 1;
                    last = z;
                }
                z += 1;
            }
            if n >= min {
                v.push((i, last + 1));
            }
            i = z.max(i + 1);
        } else {
            i += 1;
        }
    }
    v
}

fn term_spans(s: &[char], term: &str, case: bool) -> Vec<(usize, usize)> {
    let fold = |c: char| {
        if case {
            c
        } else {
            c.to_lowercase().next().unwrap_or(c)
        }
    };
    let q: Vec<char> = term.chars().map(fold).collect();
    let low: Vec<char> = s.iter().map(|c| fold(*c)).collect();
    let mut v = Vec::new();
    if q.is_empty() {
        return v;
    }
    let mut i = 0;
    while i + q.len() <= low.len() {
        if low[i..i + q.len()] == q[..] {
            v.push((i, i + q.len()));
            i += q.len();
        } else {
            i += 1;
        }
    }
    v
}

/// What to black out on each page (page space boxes), found in PDFium's characters.
/// Boxes (page space, per page) round every match of `terms`.
pub(crate) fn find_boxes(
    b: &[u8],
    terms: &[String],
    case: bool,
) -> Result<Vec<Vec<[f32; 4]>>, Error> {
    redaction_boxes(b, terms, false, false, false, case)
}

fn redaction_boxes(
    b: &[u8],
    terms: &[String],
    emails: bool,
    phones: bool,
    numbers: bool,
    case: bool,
) -> Result<Vec<Vec<[f32; 4]>>, Error> {
    with_pdfium(b, "", |doc| {
        doc.pages()
            .iter()
            .map(|p| {
                let t = p.text().map_err(crate::pdf::pdfium_err)?;
                let chars: Vec<Ch> = t
                    .chars()
                    .iter()
                    .filter_map(|c| {
                        let ch = c.unicode_char()?;
                        let b = c
                            .loose_bounds()
                            .map(|r| {
                                [
                                    r.left().value,
                                    r.bottom().value,
                                    r.right().value,
                                    r.top().value,
                                ]
                            })
                            .unwrap_or([0.0; 4]);
                        Some(Ch {
                            c: if ch == '\r' { '\n' } else { ch },
                            b,
                        })
                    })
                    .collect();
                let s: Vec<char> = chars.iter().map(|c| c.c).collect();
                let mut spans = Vec::new();
                for term in terms {
                    spans.extend(term_spans(&s, term, case));
                }
                if emails {
                    spans.extend(email_spans(&s));
                }
                if phones {
                    spans.extend(digit_spans(&s, 8));
                }
                if numbers {
                    spans.extend(digit_spans(&s, 9));
                }
                let mut boxes: Vec<[f32; 4]> = Vec::new();
                for (a, z) in spans {
                    // One box per line of the match.
                    let mut cur: Option<[f32; 4]> = None;
                    for ch in &chars[a..z] {
                        if ch.b == [0.0; 4] || ch.c.is_whitespace() && ch.b[2] - ch.b[0] < 0.01 {
                            continue;
                        }
                        cur = Some(match cur {
                            Some(c) if (ch.b[1] - c[1]).abs() < (c[3] - c[1]).max(1.0) * 0.6 => [
                                c[0].min(ch.b[0]),
                                c[1].min(ch.b[1]),
                                c[2].max(ch.b[2]),
                                c[3].max(ch.b[3]),
                            ],
                            Some(c) => {
                                boxes.push(c);
                                ch.b
                            }
                            None => ch.b,
                        });
                    }
                    boxes.extend(cur);
                }
                Ok(boxes
                    .into_iter()
                    .map(|b| [b[0] - 1.0, b[1] - 1.0, b[2] + 1.0, b[3] + 1.0])
                    .collect())
            })
            .collect()
    })
}

/// Black boxes drawn in, then each page with any is replaced by a picture of itself: the text under them is gone.
fn redact(
    name: &str,
    b: &[u8],
    terms: &[String],
    flags: [bool; 4],
    clean: bool,
) -> Result<Out, Error> {
    let [emails, phones, numbers, case] = flags;
    let boxes = redaction_boxes(b, terms, emails, phones, numbers, case)?;
    let hits: usize = boxes.iter().map(Vec::len).sum();
    if hits == 0 {
        return user("Nothing matched, so nothing was redacted.");
    }
    let mut d = load(b, "")?;
    let (_, ids) = crate::pdf::flatten(&mut d)?;
    for (id, bx) in ids.iter().zip(&boxes) {
        if bx.is_empty() {
            continue;
        }
        let mut c = String::from("q 0 g ");
        for r in bx {
            let _ = write!(
                c,
                "{:.2} {:.2} {:.2} {:.2} re ",
                r[0],
                r[1],
                r[2] - r[0],
                r[3] - r[1]
            );
        }
        c.push_str("f Q\n");
        crate::pdf::wrap_content(&mut d, *id, "q\n", &format!("\nQ\n{c}"))?;
    }
    let boxed = save(&mut d, None)?;
    let pics: Vec<Option<(Vec<u8>, u32, u32)>> = with_pdfium(&boxed, "", |doc| {
        boxes
            .iter()
            .enumerate()
            .map(|(i, bx)| {
                if bx.is_empty() {
                    return Ok(None);
                }
                let p = doc.pages().get(i as _).map_err(crate::pdf::pdfium_err)?;
                let img = crate::pdfx::draw(&p, 200.0)?;
                let (w, h) = img.dimensions();
                Ok(Some((
                    crate::image::encode_rgba(&img, crate::image::Format::Jpg, 90, "#ffffff")?,
                    w,
                    h,
                )))
            })
            .collect()
    })?;
    let mut d = load(&boxed, "")?;
    let (_, ids) = crate::pdf::flatten(&mut d)?;
    let mut pages = 0;
    for (id, pic) in ids.iter().zip(pics) {
        let Some((jpg, pw, ph)) = pic else { continue };
        pages += 1;
        let (w, h) = seen_size(&d, *id);
        let img = d.add_object(Stream::new(
            dictionary! { "Type" => "XObject", "Subtype" => "Image", "Width" => pw as i64, "Height" => ph as i64, "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8, "Filter" => "DCTDecode" },
            jpg,
        ));
        let mut content = Stream::new(
            Dictionary::new(),
            format!("q {w:.2} 0 0 {h:.2} 0 0 cm /Im0 Do Q").into_bytes(),
        );
        let _ = content.compress();
        let content = d.add_object(content);
        let parent = d
            .get_dictionary(*id)
            .map_err(lo)?
            .get(b"Parent")
            .cloned()
            .map_err(lo)?;
        d.objects.insert(
            *id,
            Object::Dictionary(dictionary! {
                "Type" => "Page",
                "Parent" => parent,
                "MediaBox" => vec![0.into(), 0.into(), Object::Real(w as f64), Object::Real(h as f64)],
                "Resources" => dictionary! { "XObject" => dictionary! { "Im0" => img } },
                "Contents" => content,
            }),
        );
    }
    if clean {
        crate::pdf::strip(&mut d)?;
    }
    Ok(Out {
        files: vec![(pdf_name(name, "-redacted"), save(&mut d, None)?, PDF)],
        text: Some(format!(
            "Blacked out {hits} {} on {pages} {}. Those pages are now pictures, so the text under the boxes is gone for good; other pages are unchanged.",
            if hits == 1 { "match" } else { "matches" },
            if pages == 1 { "page" } else { "pages" }
        )),
    })
}

// ---------- compare ----------

fn lines_of(t: &str) -> Vec<String> {
    t.lines()
        .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|l| !l.is_empty())
        .collect()
}

/// Line diff by longest common subsequence: (- or +, line).
fn diff(a: &[String], b: &[String]) -> Vec<(char, String)> {
    let (n, m) = (a.len(), b.len());
    let mut t = vec![vec![0u32; m + 1]; n + 1];
    for i in (0..n).rev() {
        for j in (0..m).rev() {
            t[i][j] = if a[i] == b[j] {
                t[i + 1][j + 1] + 1
            } else {
                t[i + 1][j].max(t[i][j + 1])
            };
        }
    }
    let (mut i, mut j, mut out) = (0, 0, Vec::new());
    while i < n || j < m {
        if i < n && j < m && a[i] == b[j] {
            i += 1;
            j += 1;
        } else if j < m && (i == n || t[i][j + 1] >= t[i + 1][j]) {
            out.push(('+', b[j].clone()));
            j += 1;
        } else {
            out.push(('−', a[i].clone()));
            i += 1;
        }
    }
    out
}

fn compare(a: (&str, &[u8]), b: (&str, &[u8])) -> Result<String, Error> {
    let ta = crate::pdf::texts(a.1, "").map_err(|e| named(a.0, e))?;
    let tb = crate::pdf::texts(b.1, "").map_err(|e| named(b.0, e))?;
    let mut out = format!(
        "{}: {} pages · {}: {} pages\n",
        a.0,
        ta.len(),
        b.0,
        tb.len()
    );
    let mut changed = 0;
    for k in 0..ta.len().max(tb.len()) {
        let (x, y) = (
            ta.get(k).map(|t| lines_of(t)),
            tb.get(k).map(|t| lines_of(t)),
        );
        let d = diff(x.as_deref().unwrap_or(&[]), y.as_deref().unwrap_or(&[]));
        if d.is_empty() {
            continue;
        }
        changed += 1;
        let note = match (&x, &y) {
            (None, _) => " (only in the second)",
            (_, None) => " (only in the first)",
            _ => "",
        };
        let _ = write!(out, "\nPage {}{note}\n", k + 1);
        for (s, l) in d.iter().take(200) {
            let _ = writeln!(out, "{s} {l}");
        }
        if d.len() > 200 {
            let _ = writeln!(out, "… and {} more changed lines", d.len() - 200);
        }
    }
    if changed == 0 {
        out.push_str("\nThe text is the same on every page.");
    } else {
        let _ = write!(
            out,
            "\nText differs on {changed} {}.",
            if changed == 1 { "page" } else { "pages" }
        );
    }
    out.push_str("\nOnly the text is compared, not pictures or layout.");
    Ok(out)
}

fn named(name: &str, e: Error) -> Error {
    match e {
        Error::User(m) => Error::User(format!("{name}: {m}")),
        e => e,
    }
}

// ---------- bookmarks ----------

fn outline_text(d: &Document) -> String {
    let toc = d.get_toc().map(|t| t.toc).unwrap_or_default();
    toc.iter()
        .map(|t| {
            format!(
                "{}{} | {}",
                "  ".repeat(t.level.saturating_sub(1)),
                t.title,
                t.page
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// "  Title | 5" lines: two spaces (or a tab) a level, the page after the last |.
fn parse_outline(s: &str, n: usize) -> Result<Vec<(usize, String, usize)>, Error> {
    let mut out = Vec::new();
    for (k, raw) in s.lines().enumerate() {
        if raw.trim().is_empty() {
            continue;
        }
        let indent: usize = raw
            .chars()
            .take_while(|c| c.is_whitespace())
            .map(|c| if c == '\t' { 2 } else { 1 })
            .sum();
        let line = raw.trim();
        let (title, page) = match line.rsplit_once('|') {
            Some((t, p)) => (t.trim(), p.trim()),
            None => match line.rsplit_once(char::is_whitespace) {
                Some((t, p)) if p.parse::<usize>().is_ok() => (t.trim(), p),
                _ => {
                    return user(format!(
                        "Line {}: put the page after a |, like \"{line} | 1\".",
                        k + 1
                    ));
                }
            },
        };
        let page: usize = page
            .parse()
            .map_err(|_| Error::User(format!("Line {}: \"{page}\" isn't a page number.", k + 1)))?;
        if page == 0 || page > n {
            return user(format!(
                "Line {}: this PDF has {n} pages, so there's no page {page}.",
                k + 1
            ));
        }
        if title.is_empty() {
            return user(format!("Line {}: the bookmark needs a title.", k + 1));
        }
        let level = indent / 2;
        let prev = out
            .last()
            .map(|x: &(usize, String, usize)| x.0 + 1)
            .unwrap_or(0);
        out.push((level.min(prev), title.to_string(), page));
    }
    Ok(out)
}

/// Replaces the bookmarks with a nested list.
fn write_outline(d: &mut Document, items: &[(usize, String, usize)]) -> Result<(), Error> {
    let pages: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let root = d.new_object_id();
    let ids: Vec<ObjectId> = items.iter().map(|_| d.new_object_id()).collect();
    // Each item's parent: the nearest earlier item one level up.
    let parent: Vec<Option<usize>> = (0..items.len())
        .map(|i| {
            (0..i)
                .rev()
                .find(|&j| items[j].0 + 1 == items[i].0)
                .filter(|_| items[i].0 > 0)
        })
        .collect();
    let kids =
        |p: Option<usize>| -> Vec<usize> { (0..items.len()).filter(|&i| parent[i] == p).collect() };
    for (i, (_, title, page)) in items.iter().enumerate() {
        let sibs = kids(parent[i]);
        let at = sibs.iter().position(|&s| s == i).unwrap();
        let mut it = dictionary! {
            "Title" => pdf_string(title),
            "Parent" => Object::Reference(parent[i].map(|p| ids[p]).unwrap_or(root)),
            "Dest" => vec![Object::Reference(pages[page - 1]), Object::Name(b"Fit".to_vec())],
        };
        if at > 0 {
            it.set("Prev", Object::Reference(ids[sibs[at - 1]]));
        }
        if at + 1 < sibs.len() {
            it.set("Next", Object::Reference(ids[sibs[at + 1]]));
        }
        let mine = kids(Some(i));
        if let (Some(f), Some(l)) = (mine.first(), mine.last()) {
            it.set("First", Object::Reference(ids[*f]));
            it.set("Last", Object::Reference(ids[*l]));
            it.set("Count", mine.len() as i64);
        }
        d.objects.insert(ids[i], Object::Dictionary(it));
    }
    let top = kids(None);
    let cat = d.catalog_mut().map_err(lo)?;
    if top.is_empty() {
        cat.remove(b"Outlines");
        return Ok(());
    }
    cat.set("Outlines", Object::Reference(root));
    cat.set("PageMode", "UseOutlines");
    d.objects.insert(
        root,
        Object::Dictionary(dictionary! {
            "Type" => "Outlines",
            "First" => Object::Reference(ids[top[0]]),
            "Last" => Object::Reference(ids[*top.last().unwrap()]),
            "Count" => top.len() as i64,
        }),
    );
    Ok(())
}

// ---------- the ops ----------

pub fn each(op: &Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    match op {
        Op::Stamp {
            marks,
            pages,
            start,
        } => {
            if marks.iter().all(|m| m.text.trim().is_empty()) {
                return user("Type the text to add.");
            }
            let mut d = load(b, "")?;
            let (_, ids) = crate::pdf::flatten(&mut d)?;
            let picks = parse_pages(pages, ids.len())?;
            let last = *start as u64 + picks.len() as u64 - 1;
            let plan: Vec<(ObjectId, Vec<(&Mark, String)>)> = picks
                .iter()
                .enumerate()
                .map(|(k, &i)| {
                    let n = *start as u64 + k as u64;
                    (
                        ids[i],
                        marks
                            .iter()
                            .filter(|m| !m.text.trim().is_empty())
                            .map(|m| (m, fill(&m.text, n, last, stem(name))))
                            .collect(),
                    )
                })
                .collect();
            let missing = stamp(&mut d, &plan)?;
            Ok(Out {
                files: vec![(pdf_name(name, "-marked"), save(&mut d, None)?, PDF)],
                text: missing_note(&missing),
            })
        }
        Op::Unwatermark { text } => {
            let mut d = load(b, "")?;
            let n = unwatermark(&mut d, text)?;
            if n == 0 {
                return user(if text.trim().is_empty() {
                    "No marked watermark found. Type the watermark's text to look for it."
                } else {
                    "No watermark with that text found. Watermarks that are part of a picture can't be removed."
                });
            }
            Ok(Out {
                files: vec![(pdf_name(name, "-no-watermark"), save(&mut d, None)?, PDF)],
                text: Some(format!(
                    "Removed {n} watermark {}.",
                    if n == 1 { "piece" } else { "pieces" }
                )),
            })
        }
        Op::Redact {
            terms,
            emails,
            phones,
            numbers,
            case,
            clean,
        } => {
            let list: Vec<String> = terms
                .lines()
                .map(str::trim)
                .filter(|t| !t.is_empty())
                .map(String::from)
                .collect();
            if list.is_empty() && !emails && !phones && !numbers {
                return user(
                    "Type the words to black out, or pick emails, phone numbers or long numbers.",
                );
            }
            redact(name, b, &list, [*emails, *phones, *numbers, *case], *clean)
        }
        Op::Bookmarks { outline } => {
            let mut d = load(b, "")?;
            let n = d.get_pages().len();
            if outline.trim().is_empty() {
                let t = outline_text(&d);
                return Ok(Out {
                    files: vec![],
                    text: Some(if t.is_empty() {
                        "This PDF has no bookmarks yet. Write them one a line, two spaces in for each level down:\nIntroduction | 1\n  Background | 2\nResults | 5".into()
                    } else {
                        format!("{t}\n\nCopy this into the box, change it, and run again to save.")
                    }),
                });
            }
            let items = parse_outline(outline, n)?;
            write_outline(&mut d, &items)?;
            Ok(Out {
                files: vec![(pdf_name(name, "-bookmarked"), save(&mut d, None)?, PDF)],
                text: Some(format!("{} bookmarks saved.", items.len())),
            })
        }
        _ => unreachable!("not a mark"),
    }
}

pub fn combine(
    op: &Op,
    files: Vec<(String, Vec<u8>)>,
    mut tick: impl FnMut(usize),
) -> Result<Out, Error> {
    match op {
        Op::Bates {
            prefix,
            suffix,
            start,
            digits,
            at,
            size,
        } => {
            let mut n = *start;
            let mut out = Out::default();
            let mut report = Vec::new();
            let mark = Mark {
                text: String::new(),
                at: at.clone(),
                size: *size,
                color: String::new(),
                opacity: 1.0,
                angle: 0.0,
                under: false,
                bold: false,
                margin: 8.0,
                tile: false,
                role: String::new(),
            };
            let label = |n: u64| {
                format!(
                    "{prefix}{n:0w$}{suffix}",
                    w = (*digits).clamp(1, 12) as usize
                )
            };
            for (k, (name, b)) in files.iter().enumerate() {
                let mut d = load(b, "").map_err(|e| named(name, e))?;
                let (_, ids) = crate::pdf::flatten(&mut d)?;
                let first = n;
                let plan: Vec<(ObjectId, Vec<(&Mark, String)>)> = ids
                    .iter()
                    .map(|id| {
                        let t = label(n);
                        n += 1;
                        (*id, vec![(&mark, t)])
                    })
                    .collect();
                stamp(&mut d, &plan)?;
                out.files
                    .push((pdf_name(name, "-bates"), save(&mut d, None)?, PDF));
                report.push(format!("{name}: {} – {}", label(first), label(n - 1)));
                tick(k + 1);
            }
            out.text = Some(report.join("\n"));
            Ok(out)
        }
        Op::Overlay { under, first } => {
            if files.len() != 2 {
                return user("Pick two PDFs: the document first, then the letterhead.");
            }
            let mut d = load(&files[0].1, "").map_err(|e| named(&files[0].0, e))?;
            let top = load(&files[1].1, "").map_err(|e| named(&files[1].0, e))?;
            let n = overlay(&mut d, &top, *under, *first)?;
            Ok(Out {
                files: vec![(
                    pdf_name(&files[0].0, "-letterhead"),
                    save(&mut d, None)?,
                    PDF,
                )],
                text: Some(format!(
                    "{} laid {} {n} {}.",
                    files[1].0,
                    if *under { "under" } else { "over" },
                    if n == 1 { "page" } else { "pages" }
                )),
            })
        }
        Op::Compare => {
            if files.len() != 2 {
                return user("Pick two PDFs to compare.");
            }
            Ok(Out {
                files: vec![],
                text: Some(compare(
                    (&files[0].0, &files[0].1),
                    (&files[1].0, &files[1].1),
                )?),
            })
        }
        _ => unreachable!("not a combined mark"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pdf::mul;

    #[test]
    fn patterns_and_outlines_read_right() {
        let s: Vec<char> = "Mail asha.rao@example.in, call +91 98765-43210 or ref 123456789012."
            .chars()
            .collect();
        let txt = |v: Vec<(usize, usize)>| {
            v.into_iter()
                .map(|(a, z)| s[a..z].iter().collect::<String>())
                .collect::<Vec<_>>()
        };
        assert_eq!(txt(email_spans(&s)), ["asha.rao@example.in"]);
        assert_eq!(txt(digit_spans(&s, 8)), ["+91 98765-43210", "123456789012"]);
        assert_eq!(txt(term_spans(&s, "ASHA", false)), ["asha"]);
        assert!(term_spans(&s, "ASHA", true).is_empty());
        let o = parse_outline("Intro | 1\n  Part a | 2\n    Deep 3\nEnd | 3", 3).unwrap();
        assert_eq!(
            o,
            vec![
                (0, "Intro".into(), 1),
                (1, "Part a".into(), 2),
                (2, "Deep".into(), 3),
                (0, "End".into(), 3)
            ]
        );
        assert!(parse_outline("Intro | 9", 3).is_err());
        let a: Vec<String> = ["a", "b", "c"].map(String::from).to_vec();
        let b: Vec<String> = ["a", "c", "d"].map(String::from).to_vec();
        assert_eq!(diff(&a, &b), vec![('−', "b".into()), ('+', "d".into())]);
        assert_eq!(fill("{page} of {pages} · {file}", 2, 9, "r"), "2 of 9 · r");
        let m = invert(seen([0.0, 0.0, 100.0, 200.0], 90));
        let back = mul(seen([0.0, 0.0, 100.0, 200.0], 90), m);
        assert!(
            (back[0] - 1.0).abs() < 1e-4 && back[4].abs() < 1e-3 && back[5].abs() < 1e-3,
            "{back:?}"
        );
    }
}
