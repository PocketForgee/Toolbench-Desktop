//! What the PDF studios need: a page and form map (describe), find with boxes, filling and adding form
//! fields, drawing or annotating (text, shapes, ink, highlights, pictures, signatures), arranging pages,
//! and mail merge from a CSV.
//!
//! The studios work in "seen" points: the page as it's shown, origin top left, y down.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::fmt::Write as _;

use base64::Engine as _;
use lopdf::{Dictionary, Document, Object, ObjectId, Stream, dictionary};
use serde::Deserialize;
use serde_json::json;

use crate::Error;
use crate::pdf::{
    Mat, Op, Out, cm, flatten, lo, load, page_box, pdf_name, pdf_string, rotation, save, seen,
    seen_size, user,
};
use crate::pdfx::add_resource;

const PDF: &str = "application/pdf";
/// One progress type for the merge inside mail merge, so the generic calls don't nest for ever.
const NOOP: fn(usize) = |_| {};

/// A number as a PDF real.
fn real(v: f32) -> Object {
    Object::Real(v as f64)
}

fn apply(m: Mat, x: f32, y: f32) -> (f32, f32) {
    (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
}

fn invert(m: Mat) -> Mat {
    let det = m[0] * m[3] - m[1] * m[2];
    let (a, b, c, d) = (m[3] / det, -m[1] / det, -m[2] / det, m[0] / det);
    [a, b, c, d, -(m[4] * a + m[5] * c), -(m[4] * b + m[5] * d)]
}

/// Page space to seen space with y up (`seen`), and its inverse.
fn to_seen(d: &Document, id: ObjectId) -> Mat {
    seen(page_box(d, id), rotation(d, id))
}

fn bbox(pts: &[(f32, f32)]) -> [f32; 4] {
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for &(x, y) in pts {
        b = [b[0].min(x), b[1].min(y), b[2].max(x), b[3].max(y)];
    }
    b
}

/// A page-space rectangle as seen: [x, y, w, h], top left, y down.
fn rect_seen(d: &Document, page: ObjectId, r: [f32; 4]) -> [f32; 4] {
    let m = to_seen(d, page);
    let (_, h) = seen_size(d, page);
    let b = bbox(&[
        apply(m, r[0], r[1]),
        apply(m, r[2], r[3]),
        apply(m, r[0], r[3]),
        apply(m, r[2], r[1]),
    ]);
    [b[0], h - b[3], b[2] - b[0], b[3] - b[1]]
}

/// A seen rectangle [x, y, w, h] (top left, y down) in page space.
fn rect_page(d: &Document, page: ObjectId, r: [f32; 4]) -> [f32; 4] {
    let (_, h) = seen_size(d, page);
    let m = invert(to_seen(d, page));
    let (x0, y0, x1, y1) = (r[0], h - r[1] - r[3], r[0] + r[2], h - r[1]);
    bbox(&[
        apply(m, x0, y0),
        apply(m, x1, y1),
        apply(m, x0, y1),
        apply(m, x1, y0),
    ])
}

fn num(o: &Object) -> Option<f32> {
    match o {
        Object::Integer(i) => Some(*i as f32),
        Object::Real(r) => Some(*r as f32),
        _ => None,
    }
}

fn rect_of(d: &Document, a: &Dictionary) -> Option<[f32; 4]> {
    let arr = a.get_deref(b"Rect", d).ok()?.as_array().ok()?;
    let v: Vec<f32> = arr
        .iter()
        .filter_map(|o| num(o).or_else(|| d.dereference(o).ok().and_then(|(_, o)| num(o))))
        .collect();
    (v.len() == 4).then(|| {
        [
            v[0].min(v[2]),
            v[1].min(v[3]),
            v[0].max(v[2]),
            v[1].max(v[3]),
        ]
    })
}

fn text_of(d: &Document, o: &Object) -> String {
    match o {
        Object::String(..) => crate::pdf::text_of(o),
        Object::Name(n) => String::from_utf8_lossy(n).into_owned(),
        Object::Reference(r) => d.get_object(*r).map(|o| text_of(d, o)).unwrap_or_default(),
        Object::Array(a) => a
            .iter()
            .map(|o| text_of(d, o))
            .collect::<Vec<_>>()
            .join(", "),
        _ => String::new(),
    }
}

// ---------- the form ----------

#[derive(Debug, Clone)]
struct Widget {
    id: ObjectId,
    page: usize,
    rect: [f32; 4],
    /// The checked state's name, for check boxes and radio buttons.
    on: String,
}

#[derive(Debug, Clone)]
struct Field {
    id: ObjectId,
    name: String,
    kind: &'static str,
    value: String,
    options: Vec<(String, String)>,
    multiline: bool,
    readonly: bool,
    widgets: Vec<Widget>,
    da: String,
}

fn inherit<'a>(d: &'a Document, mut id: ObjectId, key: &[u8]) -> Option<&'a Object> {
    for _ in 0..32 {
        let dict = d.get_dictionary(id).ok()?;
        if let Ok(v) = dict.get(key) {
            return Some(v);
        }
        id = dict.get(b"Parent").and_then(Object::as_reference).ok()?;
    }
    None
}

fn on_state(d: &Document, w: &Dictionary) -> String {
    w.get_deref(b"AP", d)
        .and_then(Object::as_dict)
        .and_then(|ap| ap.get_deref(b"N", d))
        .and_then(Object::as_dict)
        .map(|n| {
            n.iter()
                .map(|(k, _)| String::from_utf8_lossy(k).into_owned())
                .find(|k| k != "Off")
                .unwrap_or_default()
        })
        .unwrap_or_default()
}

fn fields(d: &Document) -> Vec<Field> {
    let pages: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let page_ix: HashMap<ObjectId, usize> =
        pages.iter().enumerate().map(|(i, p)| (*p, i)).collect();
    // Widgets listed in a page's annotations, for widgets without /P.
    let mut on_page = HashMap::new();
    for (i, p) in pages.iter().enumerate() {
        if let Ok(a) = d
            .get_dictionary(*p)
            .and_then(|p| p.get_deref(b"Annots", d))
            .and_then(Object::as_array)
        {
            for r in a.iter().filter_map(|o| o.as_reference().ok()) {
                on_page.insert(r, i);
            }
        }
    }
    let Ok(top) = d
        .catalog()
        .and_then(|c| c.get_deref(b"AcroForm", d))
        .and_then(Object::as_dict)
        .and_then(|f| f.get_deref(b"Fields", d))
        .and_then(Object::as_array)
    else {
        return vec![];
    };
    let mut out = Vec::new();
    let mut stack: Vec<(ObjectId, String)> = top
        .iter()
        .rev()
        .filter_map(|o| o.as_reference().ok())
        .map(|r| (r, String::new()))
        .collect();
    let mut seen_ids = HashSet::new();
    while let Some((id, prefix)) = stack.pop() {
        if !seen_ids.insert(id) {
            continue;
        }
        let Ok(dict) = d.get_dictionary(id) else {
            continue;
        };
        let part = dict.get(b"T").map(|t| text_of(d, t)).unwrap_or_default();
        let name = match (prefix.is_empty(), part.is_empty()) {
            (_, true) => prefix.clone(),
            (true, false) => part,
            (false, false) => format!("{prefix}.{part}"),
        };
        let kids: Vec<ObjectId> = dict
            .get_deref(b"Kids", d)
            .and_then(Object::as_array)
            .map(|a| a.iter().filter_map(|o| o.as_reference().ok()).collect())
            .unwrap_or_default();
        // Kids with names of their own are fields; kids without are this field's widgets.
        let named: Vec<ObjectId> = kids
            .iter()
            .copied()
            .filter(|k| d.get_dictionary(*k).is_ok_and(|k| k.has(b"T")))
            .collect();
        if !named.is_empty() {
            for k in named.into_iter().rev() {
                stack.push((k, name.clone()));
            }
            continue;
        }
        let ft = inherit(d, id, b"FT")
            .and_then(|o| o.as_name().ok())
            .map(|n| String::from_utf8_lossy(n).into_owned())
            .unwrap_or_default();
        let ff = inherit(d, id, b"Ff")
            .and_then(|o| o.as_i64().ok())
            .unwrap_or(0);
        let kind = match ft.as_str() {
            "Tx" => "text",
            "Btn" if ff & (1 << 16) != 0 => "button",
            "Btn" if ff & (1 << 15) != 0 => "radio",
            "Btn" => "check",
            "Ch" => "choice",
            "Sig" => "signature",
            _ => continue,
        };
        let wids: Vec<ObjectId> = if kids.is_empty() { vec![id] } else { kids };
        let widgets = wids
            .iter()
            .filter_map(|w| {
                let wd = d.get_dictionary(*w).ok()?;
                let page = wd
                    .get(b"P")
                    .and_then(Object::as_reference)
                    .ok()
                    .and_then(|p| page_ix.get(&p).copied())
                    .or_else(|| on_page.get(w).copied())?;
                Some(Widget {
                    id: *w,
                    page,
                    rect: rect_of(d, wd)?,
                    on: on_state(d, wd),
                })
            })
            .collect();
        let options = inherit(d, id, b"Opt")
            .and_then(|o| d.dereference(o).ok())
            .and_then(|(_, o)| o.as_array().ok())
            .map(|a| {
                a.iter()
                    .map(|o| match d.dereference(o).map(|(_, o)| o) {
                        Ok(Object::Array(p)) if p.len() >= 2 => {
                            (text_of(d, &p[0]), text_of(d, &p[1]))
                        }
                        Ok(o) => (text_of(d, o), text_of(d, o)),
                        Err(_) => (String::new(), String::new()),
                    })
                    .collect()
            })
            .unwrap_or_default();
        let value = inherit(d, id, b"V")
            .map(|v| text_of(d, v))
            .unwrap_or_default();
        let da = inherit(d, id, b"DA")
            .map(|v| text_of(d, v))
            .or_else(|| {
                d.catalog()
                    .ok()
                    .and_then(|c| c.get_deref(b"AcroForm", d).ok())
                    .and_then(|f| f.as_dict().ok())
                    .and_then(|f| f.get(b"DA").ok())
                    .map(|v| text_of(d, v))
            })
            .unwrap_or_default();
        out.push(Field {
            id,
            name,
            kind,
            value,
            options,
            multiline: kind == "text" && ff & (1 << 12) != 0,
            readonly: ff & 1 != 0,
            widgets,
            da,
        });
    }
    out
}

fn describe(d: &mut Document) -> Result<String, Error> {
    let (_, ids) = flatten(d)?;
    let pages: Vec<_> = ids
        .iter()
        .map(|id| {
            let (w, h) = seen_size(d, *id);
            json!({"w": w, "h": h})
        })
        .collect();
    let fs: Vec<_> = fields(d)
        .into_iter()
        .filter(|f| f.kind != "button")
        .map(|f| {
            let widgets: Vec<_> = f.widgets.iter().map(|w| json!({"page": w.page + 1, "rect": rect_seen(d, ids[w.page], w.rect), "on": w.on})).collect();
            json!({"name": f.name, "kind": f.kind, "value": f.value, "options": f.options.iter().map(|o| &o.1).collect::<Vec<_>>(), "multiline": f.multiline, "readonly": f.readonly, "widgets": widgets})
        })
        .collect();
    let outline: Vec<_> = d
        .get_toc()
        .map(|t| t.toc)
        .unwrap_or_default()
        .into_iter()
        .map(|t| json!({"level": t.level, "title": t.title, "page": t.page}))
        .collect();
    Ok(json!({"pages": pages, "fields": fs, "outline": outline}).to_string())
}

/// The font size and colour a field's DA asks for (0 = fit the box).
fn da_parts(da: &str) -> (f32, String) {
    let t: Vec<&str> = da.split_whitespace().collect();
    let size = t
        .iter()
        .position(|w| *w == "Tf")
        .and_then(|i| i.checked_sub(1))
        .and_then(|i| t[i].parse().ok())
        .unwrap_or(0.0);
    let color = if let Some(i) = t.iter().position(|w| *w == "rg") {
        t.get(i.saturating_sub(3)..i)
            .map(|c| c.join(" ") + " rg")
            .unwrap_or_default()
    } else if let Some(i) = t.iter().position(|w| *w == "g") {
        t.get(i.saturating_sub(1)..i)
            .map(|c| c.join(" ") + " g")
            .unwrap_or_default()
    } else {
        String::new()
    };
    (
        size,
        if color.is_empty() {
            "0 g".into()
        } else {
            color
        },
    )
}

fn truthy(v: &str, on: &str) -> bool {
    let l = v.trim().to_lowercase();
    matches!(
        l.as_str(),
        "yes" | "y" | "true" | "1" | "on" | "x" | "✓" | "checked"
    ) || (!on.is_empty() && l == on.to_lowercase())
}

/// Puts values in the named fields (case and dots forgiving) and draws them; returns names not found.
fn fill(
    d: &mut Document,
    values: &BTreeMap<String, String>,
) -> Result<(usize, Vec<String>), Error> {
    let fs = fields(d);
    let key = |s: &str| s.trim().to_lowercase();
    let by_name: HashMap<String, usize> = fs
        .iter()
        .enumerate()
        .flat_map(|(i, f)| {
            [
                (key(&f.name), i),
                (key(f.name.rsplit('.').next().unwrap_or(&f.name)), i),
            ]
        })
        .collect();
    let mut todo: Vec<(usize, String)> = Vec::new();
    let mut missing = Vec::new();
    for (k, v) in values {
        match by_name.get(&key(k)) {
            Some(&i) if fs[i].kind != "signature" && fs[i].kind != "button" => {
                todo.push((i, v.clone()))
            }
            _ => missing.push(k.clone()),
        }
    }
    // Text first: collect glyphs, embed one font, then draw.
    let face = &crate::doc::faces()?[0];
    let mut used = BTreeMap::new();
    for (i, v) in &todo {
        if matches!(fs[*i].kind, "text" | "choice") {
            for c in v.chars() {
                used.insert(face.gid(c), c);
            }
        }
    }
    used.insert(face.gid(' '), ' ');
    let font = crate::doc::embed_font(d, 0, &used)?;
    let mut filled = 0;
    for (i, v) in todo {
        let f = &fs[i];
        filled += 1;
        match f.kind {
            "text" | "choice" => {
                let shown = f
                    .options
                    .iter()
                    .find(|o| o.0 == v || o.1 == v)
                    .map(|o| o.1.clone())
                    .unwrap_or(v.clone());
                let stored = f
                    .options
                    .iter()
                    .find(|o| o.1 == v)
                    .map(|o| o.0.clone())
                    .unwrap_or(v.clone());
                d.get_dictionary_mut(f.id)
                    .map_err(lo)?
                    .set("V", pdf_string(&stored));
                let (size, color) = da_parts(&f.da);
                for w in &f.widgets {
                    let (bw, bh) = (w.rect[2] - w.rect[0], w.rect[3] - w.rect[1]);
                    let s = if size > 0.0 {
                        size
                    } else {
                        (bh * 0.62).clamp(4.0, 12.0)
                    };
                    let lines: Vec<String> = if f.multiline {
                        wrap(face, &shown, s, bw - 4.0)
                    } else {
                        vec![shown.replace('\n', " ")]
                    };
                    let mut c = format!(
                        "/Tx BMC q 1 1 {:.2} {:.2} re W n BT /UtkF0 {s:.2} Tf {color} ",
                        bw - 2.0,
                        bh - 2.0
                    );
                    let mut y = if f.multiline {
                        bh - 2.0 - s
                    } else {
                        (bh - s * 0.72) / 2.0
                    };
                    let mut x0 = 2.0;
                    for (k, l) in lines.iter().enumerate() {
                        let hx: String =
                            l.chars().map(|c| format!("{:04X}", face.gid(c))).collect();
                        if k == 0 {
                            let _ = write!(c, "{x0:.2} {y:.2} Td <{hx}> Tj ");
                        } else {
                            let _ = write!(c, "0 {:.2} Td <{hx}> Tj ", -s * 1.15);
                        }
                        y -= s * 1.15;
                        x0 = 0.0;
                    }
                    c.push_str("ET Q EMC");
                    let form = d.add_object(Stream::new(
                        dictionary! { "Type" => "XObject", "Subtype" => "Form", "BBox" => vec![0.into(), 0.into(), real(bw), real(bh)], "Resources" => dictionary! { "Font" => dictionary! { "UtkF0" => font } } },
                        c.into_bytes(),
                    ));
                    d.get_dictionary_mut(w.id)
                        .map_err(lo)?
                        .set("AP", dictionary! { "N" => form });
                }
            }
            "check" => {
                for w in &f.widgets {
                    let on = if w.on.is_empty() {
                        "Yes"
                    } else {
                        w.on.as_str()
                    };
                    let state = if truthy(&v, on) { on } else { "Off" };
                    d.get_dictionary_mut(w.id)
                        .map_err(lo)?
                        .set("AS", Object::Name(state.as_bytes().to_vec()));
                    d.get_dictionary_mut(f.id)
                        .map_err(lo)?
                        .set("V", Object::Name(state.as_bytes().to_vec()));
                }
            }
            "radio" => {
                // The value names a button by its state name or, failing that, by position (1, 2…).
                let pick = f
                    .widgets
                    .iter()
                    .position(|w| w.on.eq_ignore_ascii_case(v.trim()))
                    .or_else(|| {
                        v.trim()
                            .parse::<usize>()
                            .ok()
                            .and_then(|n| n.checked_sub(1))
                            .filter(|n| *n < f.widgets.len())
                    });
                let mut chosen = "Off".to_string();
                for (k, w) in f.widgets.iter().enumerate() {
                    let state = if Some(k) == pick {
                        w.on.clone()
                    } else {
                        "Off".into()
                    };
                    if Some(k) == pick {
                        chosen = state.clone();
                    }
                    d.get_dictionary_mut(w.id)
                        .map_err(lo)?
                        .set("AS", Object::Name(state.into_bytes()));
                }
                d.get_dictionary_mut(f.id)
                    .map_err(lo)?
                    .set("V", Object::Name(chosen.into_bytes()));
            }
            _ => {}
        }
    }
    if let Ok(Object::Reference(af)) = d.catalog().map_err(lo)?.get(b"AcroForm").cloned() {
        d.get_dictionary_mut(af)
            .map_err(lo)?
            .set("NeedAppearances", false);
    } else if let Ok(af) = d
        .catalog_mut()
        .map_err(lo)?
        .get_mut(b"AcroForm")
        .and_then(Object::as_dict_mut)
    {
        af.set("NeedAppearances", false);
    }
    Ok((filled, missing))
}

fn wrap(face: &crate::doc::Face, s: &str, size: f32, w: f32) -> Vec<String> {
    let mut out = Vec::new();
    for para in s.split('\n') {
        let mut line = String::new();
        for word in para.split(' ') {
            let cand = if line.is_empty() {
                word.to_string()
            } else {
                format!("{line} {word}")
            };
            if face.width(&cand, size) > w && !line.is_empty() {
                out.push(std::mem::replace(&mut line, word.to_string()));
            } else {
                line = cand;
            }
        }
        out.push(line);
    }
    out
}

/// Flattens the form into the pages with PDFium, so values show and print the same everywhere.
fn flat(b: &[u8]) -> Result<Vec<u8>, Error> {
    Ok(crate::pdfx::flatten_form("x.pdf", b)?.files.remove(0).1)
}

// ---------- adding fields ----------

#[derive(Debug, Clone, Deserialize)]
pub struct NewField {
    pub page: usize,
    /// text, multiline, check, choice.
    pub kind: String,
    pub name: String,
    /// Seen points: x, y (top left), width, height.
    pub rect: [f32; 4],
    #[serde(default)]
    pub options: Vec<String>,
    #[serde(default)]
    pub size: f32,
}

fn helv() -> Dictionary {
    dictionary! { "Type" => "Font", "Subtype" => "Type1", "BaseFont" => "Helvetica", "Encoding" => "WinAnsiEncoding" }
}

fn add_fields(d: &mut Document, list: &[NewField]) -> Result<usize, Error> {
    if list.is_empty() {
        return user("Draw at least one box on a page first.");
    }
    let (_, ids) = flatten(d)?;
    let taken: HashSet<String> = fields(d).into_iter().map(|f| f.name).collect();
    let mut names = taken.clone();
    // The form, made if missing, with Helvetica and ZapfDingbats for viewers that redraw fields.
    let helv_id = d.add_object(helv());
    let zadb = d.add_object(
        dictionary! { "Type" => "Font", "Subtype" => "Type1", "BaseFont" => "ZapfDingbats" },
    );
    let cat = d.catalog().map_err(lo)?.clone();
    let af_id = match cat.get(b"AcroForm") {
        Ok(Object::Reference(r)) => *r,
        Ok(Object::Dictionary(x)) => {
            let r = d.add_object(x.clone());
            d.catalog_mut().map_err(lo)?.set("AcroForm", r);
            r
        }
        _ => {
            let r = d.add_object(dictionary! { "Fields" => Vec::<Object>::new() });
            d.catalog_mut().map_err(lo)?.set("AcroForm", r);
            r
        }
    };
    {
        let af = d.get_dictionary_mut(af_id).map_err(lo)?;
        if !af.has(b"DA") {
            af.set("DA", Object::string_literal("/Helv 0 Tf 0 g"));
        }
        let mut dr = af
            .get(b"DR")
            .and_then(Object::as_dict)
            .cloned()
            .unwrap_or_default();
        let mut fonts = dr
            .get(b"Font")
            .and_then(Object::as_dict)
            .cloned()
            .unwrap_or_default();
        if !fonts.has(b"Helv") {
            fonts.set("Helv", helv_id);
        }
        if !fonts.has(b"ZaDb") {
            fonts.set("ZaDb", zadb);
        }
        dr.set("Font", fonts);
        af.set("DR", dr);
        af.set("NeedAppearances", true);
    }
    let mut new_refs = Vec::new();
    for f in list {
        let Some(&page) = f.page.checked_sub(1).and_then(|i| ids.get(i)) else {
            return user(format!(
                "This PDF has {} pages, so there's no page {}.",
                ids.len(),
                f.page
            ));
        };
        let base = if f.name.trim().is_empty() {
            format!("field{}", names.len() + 1)
        } else {
            f.name.trim().replace('.', "_")
        };
        let mut name = base.clone();
        let mut k = 2;
        while names.contains(&name) {
            name = format!("{base}_{k}");
            k += 1;
        }
        names.insert(name.clone());
        let r = rect_page(d, page, f.rect);
        let (bw, bh) = (r[2] - r[0], r[3] - r[1]);
        if bw < 4.0 || bh < 4.0 {
            return user("A box is too small to hold anything. Draw it bigger.");
        }
        let size = if f.size > 0.0 { f.size } else { 0.0 };
        let rot = rotation(d, page);
        let border = format!(
            "q 0.6 g 0.6 G 1 w 0.5 0.5 {:.2} {:.2} re S Q",
            bw - 1.0,
            bh - 1.0
        );
        let form = |d: &mut Document, body: String, res: Dictionary| {
            d.add_object(Stream::new(
                dictionary! { "Type" => "XObject", "Subtype" => "Form", "BBox" => vec![0.into(), 0.into(), real(bw), real(bh)], "Resources" => res },
                body.into_bytes(),
            ))
        };
        let mut w = dictionary! {
            "Type" => "Annot",
            "Subtype" => "Widget",
            "T" => pdf_string(&name),
            "Rect" => vec![real(r[0]), real(r[1]), real(r[2]), real(r[3])],
            "P" => page,
            "F" => 4,
            "BS" => dictionary! { "W" => 1, "S" => "S" },
            "MK" => dictionary! { "BC" => vec![real(0.6), real(0.6), real(0.6)], "BG" => vec![1.into(), 1.into(), 1.into()], "R" => rot },
        };
        match f.kind.as_str() {
            "check" => {
                let on = form(
                    d,
                    format!(
                        "{border} q BT 0 g /ZaDb {:.2} Tf {:.2} {:.2} Td (4) Tj ET Q",
                        bh * 0.8,
                        bw * 0.15,
                        bh * 0.2
                    ),
                    dictionary! { "Font" => dictionary! { "ZaDb" => zadb } },
                );
                let off = form(d, border.clone(), Dictionary::new());
                w.set("FT", "Btn");
                w.set("DA", Object::string_literal("/ZaDb 0 Tf 0 g"));
                w.set("V", "Off");
                w.set("AS", "Off");
                w.set(
                    "AP",
                    dictionary! { "N" => dictionary! { "Yes" => on, "Off" => off } },
                );
                if let Ok(Object::Dictionary(mk)) = w.get_mut(b"MK") {
                    mk.set("CA", Object::string_literal("4"));
                }
            }
            kind => {
                w.set("FT", if kind == "choice" { "Ch" } else { "Tx" });
                w.set("DA", Object::string_literal(format!("/Helv {size} Tf 0 g")));
                w.set("V", Object::string_literal(""));
                if kind == "multiline" {
                    w.set("Ff", 1 << 12);
                }
                if kind == "choice" {
                    if f.options.is_empty() {
                        return user(format!("The list \"{name}\" needs choices: one a line."));
                    }
                    w.set("Ff", 1 << 17);
                    w.set(
                        "Opt",
                        f.options.iter().map(|o| pdf_string(o)).collect::<Vec<_>>(),
                    );
                }
                let ap = form(d, border.clone(), Dictionary::new());
                w.set("AP", dictionary! { "N" => ap });
            }
        }
        let wid = d.add_object(w);
        add_annot(d, page, wid)?;
        new_refs.push(Object::Reference(wid));
    }
    let n = new_refs.len();
    let af = d.get_dictionary_mut(af_id).map_err(lo)?;
    let mut all = af
        .get(b"Fields")
        .and_then(Object::as_array)
        .cloned()
        .unwrap_or_default();
    all.extend(new_refs);
    af.set("Fields", all);
    Ok(n)
}

fn add_annot(d: &mut Document, page: ObjectId, a: ObjectId) -> Result<(), Error> {
    let existing = d.get_dictionary(page).map_err(lo)?.get(b"Annots").cloned();
    let mut arr = match existing {
        Ok(Object::Reference(r)) => d
            .get_object(r)
            .and_then(Object::as_array)
            .cloned()
            .unwrap_or_default(),
        Ok(Object::Array(a)) => a,
        _ => vec![],
    };
    arr.push(Object::Reference(a));
    d.get_dictionary_mut(page).map_err(lo)?.set("Annots", arr);
    Ok(())
}

// ---------- drawing and annotating ----------

/// One mark from the editor, in seen points (top left, y down).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub page: usize,
    /// text, rect, ellipse, line, arrow, ink, highlight, underline, strike, whiteout, image, note.
    pub kind: String,
    #[serde(default)]
    pub x: f32,
    #[serde(default)]
    pub y: f32,
    #[serde(default)]
    pub w: f32,
    #[serde(default)]
    pub h: f32,
    /// line and arrow ends, ink strokes.
    #[serde(default)]
    pub points: Vec<Vec<[f32; 2]>>,
    #[serde(default)]
    pub text: String,
    #[serde(default = "twelve")]
    pub size: f32,
    #[serde(default)]
    pub bold: bool,
    #[serde(default)]
    pub color: String,
    /// Fill colour for boxes and ellipses; empty for none.
    #[serde(default)]
    pub fill: String,
    #[serde(default = "two")]
    pub width: f32,
    #[serde(default = "one")]
    pub opacity: f32,
    /// image: base64 PNG or JPEG.
    #[serde(default)]
    pub data: String,
}

fn twelve() -> f32 {
    12.0
}
fn two() -> f32 {
    2.0
}
fn one() -> f32 {
    1.0
}

fn rgb(c: &str, or: (f32, f32, f32)) -> (f32, f32, f32) {
    crate::doc::rgb(c, or)
}

fn ellipse(x: f32, y: f32, w: f32, h: f32) -> String {
    let (rx, ry) = (w / 2.0, h / 2.0);
    let (cx, cy) = (x + rx, y + ry);
    let k = 0.5523;
    format!(
        "{:.2} {:.2} m {:.2} {:.2} {:.2} {:.2} {:.2} {:.2} c {:.2} {:.2} {:.2} {:.2} {:.2} {:.2} c {:.2} {:.2} {:.2} {:.2} {:.2} {:.2} c {:.2} {:.2} {:.2} {:.2} {:.2} {:.2} c ",
        cx + rx,
        cy,
        cx + rx,
        cy + k * ry,
        cx + k * rx,
        cy + ry,
        cx,
        cy + ry,
        cx - k * rx,
        cy + ry,
        cx - rx,
        cy + k * ry,
        cx - rx,
        cy,
        cx - rx,
        cy - k * ry,
        cx - k * rx,
        cy - ry,
        cx,
        cy - ry,
        cx + k * rx,
        cy - ry,
        cx + rx,
        cy - k * ry,
        cx + rx,
        cy
    )
}

/// A drawn item: its drawing in seen space (y up), its box there, and what it needs.
struct Drawn {
    ops: String,
    bbox: [f32; 4],
    alpha: f32,
    multiply: bool,
    image: Option<ObjectId>,
}

fn image_object(d: &mut Document, data: &str) -> Result<(ObjectId, u32, u32), Error> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.split(',').next_back().unwrap_or("").trim())
        .map_err(|_| Error::User("A picture couldn't be read.".into()))?;
    let img = crate::image::decode(&bytes)?;
    let (w, h) = (img.width(), img.height());
    if bytes.starts_with(&[0xFF, 0xD8]) && matches!(img, image::DynamicImage::ImageRgb8(_)) {
        let id = d.add_object(Stream::new(dictionary! { "Type" => "XObject", "Subtype" => "Image", "Width" => w as i64, "Height" => h as i64, "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8, "Filter" => "DCTDecode" }, bytes));
        return Ok((id, w, h));
    }
    let rgba = img.to_rgba8();
    let rgb: Vec<u8> = rgba.pixels().flat_map(|p| [p[0], p[1], p[2]]).collect();
    let mut dict = dictionary! { "Type" => "XObject", "Subtype" => "Image", "Width" => w as i64, "Height" => h as i64, "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8 };
    if rgba.pixels().any(|p| p[3] < 255) {
        let a: Vec<u8> = rgba.pixels().map(|p| p[3]).collect();
        let mut sm = Stream::new(
            dictionary! { "Type" => "XObject", "Subtype" => "Image", "Width" => w as i64, "Height" => h as i64, "ColorSpace" => "DeviceGray", "BitsPerComponent" => 8 },
            a,
        );
        let _ = sm.compress();
        dict.set("SMask", d.add_object(sm));
    }
    let mut s = Stream::new(dict, rgb);
    let _ = s.compress();
    Ok((d.add_object(s), w, h))
}

fn draw_item(
    d: &mut Document,
    it: &Item,
    ph: f32,
    used: &mut [BTreeMap<u16, char>; 2],
) -> Result<Drawn, Error> {
    let (r, g, b) = rgb(&it.color, (0.85, 0.1, 0.1));
    let stroke = format!(
        "{r:.3} {g:.3} {b:.3} RG {r:.3} {g:.3} {b:.3} rg {:.2} w 1 J 1 j ",
        it.width.clamp(0.2, 40.0)
    );
    // Seen space with y up.
    let (x, y, w, h) = (it.x, ph - it.y - it.h, it.w, it.h);
    let pad = it.width;
    let boxed = [x - pad, y - pad, x + w + pad, y + h + pad];
    let pts = |k: usize| -> Vec<(f32, f32)> {
        it.points
            .get(k)
            .map(|s| s.iter().map(|p| (p[0], ph - p[1])).collect())
            .unwrap_or_default()
    };
    let mut out = Drawn {
        ops: String::new(),
        bbox: boxed,
        alpha: it.opacity.clamp(0.05, 1.0),
        multiply: false,
        image: None,
    };
    match it.kind.as_str() {
        "rect" | "ellipse" | "whiteout" => {
            let path = if it.kind == "ellipse" {
                ellipse(x, y, w, h)
            } else {
                format!("{x:.2} {y:.2} {w:.2} {h:.2} re ")
            };
            if it.kind == "whiteout" {
                out.ops = format!("1 g {path}f");
            } else if it.fill.is_empty() {
                out.ops = format!("{stroke}{path}S");
            } else {
                let (fr, fg, fb) = rgb(&it.fill, (1.0, 1.0, 1.0));
                out.ops = format!("{stroke}{fr:.3} {fg:.3} {fb:.3} rg {path}B");
            }
        }
        "highlight" | "underline" | "strike" => {
            let (hr, hg, hb) = rgb(&it.color, (1.0, 0.85, 0.0));
            out.ops = match it.kind.as_str() {
                "highlight" => {
                    out.multiply = true;
                    out.alpha = it.opacity.clamp(0.05, 1.0).min(0.6);
                    format!("{hr:.3} {hg:.3} {hb:.3} rg {x:.2} {y:.2} {w:.2} {h:.2} re f")
                }
                "underline" => format!(
                    "{hr:.3} {hg:.3} {hb:.3} RG {:.2} w {x:.2} {:.2} m {:.2} {:.2} l S",
                    (h * 0.07).max(0.8),
                    y + h * 0.08,
                    x + w,
                    y + h * 0.08
                ),
                _ => format!(
                    "{hr:.3} {hg:.3} {hb:.3} RG {:.2} w {x:.2} {:.2} m {:.2} {:.2} l S",
                    (h * 0.07).max(0.8),
                    y + h * 0.45,
                    x + w,
                    y + h * 0.45
                ),
            };
            out.bbox = [x, y, x + w, y + h];
        }
        "line" | "arrow" => {
            let p = pts(0);
            if p.len() < 2 {
                return user("A line needs two ends.");
            }
            let ((x1, y1), (x2, y2)) = (p[0], p[p.len() - 1]);
            let mut s = format!("{stroke}{x1:.2} {y1:.2} m {x2:.2} {y2:.2} l S");
            if it.kind == "arrow" {
                let a = (y2 - y1).atan2(x2 - x1);
                let l = it.width.clamp(0.2, 40.0) * 4.0 + 4.0;
                let (ax, ay) = (x2 - l * (a - 0.45).cos(), y2 - l * (a - 0.45).sin());
                let (bx, by) = (x2 - l * (a + 0.45).cos(), y2 - l * (a + 0.45).sin());
                let _ = write!(
                    s,
                    " {x2:.2} {y2:.2} m {ax:.2} {ay:.2} l {bx:.2} {by:.2} l h f"
                );
            }
            out.ops = s;
            let bb = bbox(&[(x1, y1), (x2, y2)]);
            let m = it.width * 4.0 + 6.0;
            out.bbox = [bb[0] - m, bb[1] - m, bb[2] + m, bb[3] + m];
        }
        "ink" => {
            let mut s = stroke.clone();
            let mut all = Vec::new();
            for k in 0..it.points.len() {
                let p = pts(k);
                if let Some((f, rest)) = p.split_first() {
                    let _ = write!(s, "{:.2} {:.2} m ", f.0, f.1);
                    if rest.is_empty() {
                        let _ = write!(s, "{:.2} {:.2} l ", f.0 + 0.01, f.1);
                    }
                    for q in rest {
                        let _ = write!(s, "{:.2} {:.2} l ", q.0, q.1);
                    }
                    s.push_str("S ");
                }
                all.extend(p);
            }
            if all.is_empty() {
                return user("A drawing needs at least one stroke.");
            }
            out.ops = s;
            let bb = bbox(&all);
            out.bbox = [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad];
        }
        "note" => {
            // A note shows as a small sheet; its words are the annotation's text.
            let (nx, ny) = (it.x, ph - it.y - 18.0);
            out.ops = format!(
                "1 0.85 0.3 rg 0.45 0.35 0.1 RG 0.8 w {nx:.2} {ny:.2} 18 18 re B 0.45 0.35 0.1 RG {:.2} {:.2} m {:.2} {:.2} l {:.2} {:.2} m {:.2} {:.2} l {:.2} {:.2} m {:.2} {:.2} l S",
                nx + 4.0,
                ny + 13.0,
                nx + 14.0,
                ny + 13.0,
                nx + 4.0,
                ny + 9.0,
                nx + 14.0,
                ny + 9.0,
                nx + 4.0,
                ny + 5.0,
                nx + 11.0,
                ny + 5.0
            );
            out.bbox = [nx - 1.0, ny - 1.0, nx + 19.0, ny + 19.0];
        }
        "text" => {
            if it.text.trim().is_empty() {
                return user("A text box is empty. Type something or delete it.");
            }
            let k = usize::from(it.bold);
            let face = &crate::doc::faces()?[k];
            let size = it.size.clamp(4.0, 200.0);
            let lines: Vec<String> = if it.w > size {
                wrap(face, &it.text, size, it.w)
            } else {
                it.text.lines().map(String::from).collect()
            };
            let mut s = format!("BT /UtkF{k} {size:.2} Tf {r:.3} {g:.3} {b:.3} rg ");
            let top = ph - it.y;
            let mut wmax: f32 = 0.0;
            for (i, l) in lines.iter().enumerate() {
                let hx: String = l
                    .chars()
                    .map(|c| {
                        let g = face.gid(c);
                        used[k].insert(g, c);
                        format!("{g:04X}")
                    })
                    .collect();
                wmax = wmax.max(face.width(l, size));
                let _ = write!(
                    s,
                    "1 0 0 1 {:.2} {:.2} Tm <{hx}> Tj ",
                    it.x,
                    top - size * 0.92 - i as f32 * size * 1.2
                );
            }
            s.push_str("ET");
            out.ops = s;
            let bh = lines.len() as f32 * size * 1.2;
            out.bbox = [
                it.x - 1.0,
                top - bh - 2.0,
                it.x + wmax.max(it.w) + 1.0,
                top + 1.0,
            ];
        }
        "image" => {
            let (id, iw, ih) = image_object(d, &it.data)?;
            let (dw, dh) = if w > 0.0 && h > 0.0 {
                (w, h)
            } else {
                (iw as f32 * 0.75, ih as f32 * 0.75)
            };
            out.ops = format!(
                "q {dw:.2} 0 0 {dh:.2} {x:.2} {:.2} cm /UtkIm Do Q",
                ph - it.y - dh
            );
            out.bbox = [x, ph - it.y - dh, x + dw, ph - it.y];
            out.image = Some(id);
        }
        other => return user(format!("Unknown mark \"{other}\".")),
    }
    Ok(out)
}

fn draw(d: &mut Document, items: &[Item], annots: bool) -> Result<usize, Error> {
    if items.is_empty() {
        return user("Nothing has been added yet.");
    }
    let (_, ids) = flatten(d)?;
    let mut used = [BTreeMap::new(), BTreeMap::new()];
    let mut drawn = Vec::new();
    for it in items {
        let Some(&page) = it.page.checked_sub(1).and_then(|i| ids.get(i)) else {
            return user(format!(
                "This PDF has {} pages, so there's no page {}.",
                ids.len(),
                it.page
            ));
        };
        let (_, ph) = seen_size(d, page);
        drawn.push((page, draw_item(d, it, ph, &mut used)?));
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
    let font_res = || {
        let mut f = Dictionary::new();
        for (k, id) in fonts.iter().enumerate() {
            if let Some(id) = id {
                f.set(format!("UtkF{k}"), *id);
            }
        }
        f
    };
    for (n, ((page, dr), it)) in drawn.into_iter().zip(items).enumerate() {
        let m = invert(to_seen(d, page));
        let gs = format!(
            "UtkE{}{}",
            (dr.alpha * 100.0).round() as u32,
            if dr.multiply { "m" } else { "" }
        );
        let mut gsd = dictionary! { "Type" => "ExtGState", "ca" => dr.alpha, "CA" => dr.alpha };
        if dr.multiply {
            gsd.set("BM", "Multiply");
        }
        let body = format!("q /{gs} gs {} Q", dr.ops);
        if !annots {
            add_resource(d, page, "ExtGState", &gs, Object::Dictionary(gsd))?;
            if let Some(f) = fonts[0] {
                add_resource(d, page, "Font", "UtkF0", Object::Reference(f))?;
            }
            if let Some(f) = fonts[1] {
                add_resource(d, page, "Font", "UtkF1", Object::Reference(f))?;
            }
            let body = match dr.image {
                Some(im) => {
                    let name = format!("UtkIm{n}");
                    add_resource(d, page, "XObject", &name, Object::Reference(im))?;
                    body.replace("/UtkIm Do", &format!("/{name} Do"))
                }
                None => body,
            };
            crate::pdf::wrap_content(d, page, "q\n", &format!("\nQ\nq {} {body} Q\n", cm(m)))?;
            continue;
        }
        // An annotation whose appearance is the same drawing; Rect is its box in page space.
        let b = dr.bbox;
        let corners: Vec<(f32, f32)> = [(b[0], b[1]), (b[2], b[3]), (b[0], b[3]), (b[2], b[1])]
            .iter()
            .map(|&(x, y)| apply(m, x, y))
            .collect();
        let rect = bbox(&corners);
        let mut res =
            dictionary! { "ExtGState" => dictionary! { gs.as_str() => gsd }, "Font" => font_res() };
        if let Some(im) = dr.image {
            res.set("XObject", dictionary! { "UtkIm" => im });
        }
        let ap = d.add_object(Stream::new(
            dictionary! { "Type" => "XObject", "Subtype" => "Form", "BBox" => b.iter().map(|v| real(*v)).collect::<Vec<_>>(), "Matrix" => m.iter().map(|v| real(*v)).collect::<Vec<_>>(), "Resources" => res },
            body.into_bytes(),
        ));
        let (r, g, bl) = rgb(&it.color, (0.85, 0.1, 0.1));
        let color = vec![real(r), real(g), real(bl)];
        let to_page = |x: f32, y: f32| apply(m, x, y);
        let (_, ph) = seen_size(d, page);
        let mut a = dictionary! {
            "Type" => "Annot",
            "Rect" => rect.iter().map(|v| real(*v)).collect::<Vec<_>>(),
            "AP" => dictionary! { "N" => ap },
            "C" => color,
            "CA" => dr.alpha,
            "F" => 4,
            "P" => page,
            "T" => pdf_string("Tool Kit"),
            "NM" => pdf_string(&format!("utk-{n}-{}", it.kind)),
        };
        if !it.text.is_empty() {
            a.set("Contents", pdf_string(&it.text));
        }
        let quad = |x: f32, y: f32, w: f32, h: f32| -> Vec<Object> {
            let (yb, yt) = (ph - y - h, ph - y);
            [(x, yt), (x + w, yt), (x, yb), (x + w, yb)]
                .iter()
                .flat_map(|&(px, py)| {
                    let (qx, qy) = to_page(px, py);
                    [real(qx), real(qy)]
                })
                .collect()
        };
        let subtype = match it.kind.as_str() {
            "rect" | "whiteout" => "Square",
            "ellipse" => "Circle",
            "highlight" => {
                a.set("QuadPoints", quad(it.x, it.y, it.w, it.h));
                "Highlight"
            }
            "underline" => {
                a.set("QuadPoints", quad(it.x, it.y, it.w, it.h));
                "Underline"
            }
            "strike" => {
                a.set("QuadPoints", quad(it.x, it.y, it.w, it.h));
                "StrikeOut"
            }
            "line" | "arrow" => {
                let p = &it.points[0];
                let (a1, a2) = (
                    to_page(p[0][0], ph - p[0][1]),
                    to_page(p[p.len() - 1][0], ph - p[p.len() - 1][1]),
                );
                a.set("L", vec![real(a1.0), real(a1.1), real(a2.0), real(a2.1)]);
                if it.kind == "arrow" {
                    a.set(
                        "LE",
                        vec![
                            Object::Name(b"None".to_vec()),
                            Object::Name(b"ClosedArrow".to_vec()),
                        ],
                    );
                }
                "Line"
            }
            "ink" => {
                let list: Vec<Object> = it
                    .points
                    .iter()
                    .map(|s| {
                        Object::Array(
                            s.iter()
                                .flat_map(|p| {
                                    let (qx, qy) = to_page(p[0], ph - p[1]);
                                    [real(qx), real(qy)]
                                })
                                .collect(),
                        )
                    })
                    .collect();
                a.set("InkList", list);
                "Ink"
            }
            "text" => {
                a.set(
                    "DA",
                    Object::string_literal(format!(
                        "/Helv {:.1} Tf {r:.3} {g:.3} {bl:.3} rg",
                        it.size
                    )),
                );
                "FreeText"
            }
            "note" => {
                a.set("Name", "Comment");
                "Text"
            }
            _ => "Stamp",
        };
        a.set("Subtype", subtype);
        if matches!(subtype, "Square" | "Circle" | "Line" | "Ink") {
            a.set("BS", dictionary! { "W" => it.width });
        }
        let id = d.add_object(a);
        add_annot(d, page, id)?;
    }
    Ok(items.len())
}

// ---------- arranging pages ----------

#[derive(Debug, Clone, Deserialize)]
pub struct Place {
    /// From 1; 0 for a blank page.
    pub page: usize,
    #[serde(default)]
    pub turn: i64,
}

fn arrange(d: &mut Document, list: &[Place]) -> Result<(), Error> {
    if list.is_empty() {
        return user("That's every page. A PDF needs at least one.");
    }
    let (root, ids) = flatten(d)?;
    let n = ids.len();
    if let Some(p) = list.iter().find(|p| p.page > n) {
        return user(format!(
            "This PDF has {n} pages, so there's no page {}.",
            p.page
        ));
    }
    if list.iter().any(|p| p.turn.rem_euclid(90) != 0) {
        return user("Turn by 90, 180 or 270 degrees.");
    }
    let picks: Vec<usize> = list
        .iter()
        .filter(|p| p.page > 0)
        .map(|p| p.page - 1)
        .collect();
    if !picks.is_empty() {
        crate::pdf::keep(d, &picks)?;
    }
    let (_, kept) = if picks.is_empty() {
        (root, vec![])
    } else {
        flatten(d)?
    };
    let mut it = kept.into_iter();
    let mut out = Vec::with_capacity(list.len());
    let mut last = ids[0];
    for p in list {
        let id = if p.page == 0 {
            crate::pdf::blank_page(d, last)
        } else {
            it.next().expect("one kept page per pick")
        };
        last = id;
        if p.turn != 0 {
            let r = (rotation(d, id) + p.turn).rem_euclid(360);
            d.get_dictionary_mut(id).map_err(lo)?.set("Rotate", r);
        }
        out.push(id);
    }
    crate::pdf::set_kids(d, root, &out)
}

// ---------- CSV for mail merge ----------

fn csv(s: &str) -> Vec<Vec<String>> {
    let s = s.strip_prefix('\u{feff}').unwrap_or(s);
    // Semicolon files (European Excel) when the header has more of them than commas.
    let head = s.lines().next().unwrap_or("");
    let sep = if head.matches(';').count() > head.matches(',').count() {
        ';'
    } else if head.matches('\t').count() > head.matches(',').count() {
        '\t'
    } else {
        ','
    };
    let mut rows = Vec::new();
    let (mut row, mut cell, mut quoted) = (Vec::new(), String::new(), false);
    let mut it = s.chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '"' if quoted && it.peek() == Some(&'"') => {
                cell.push('"');
                it.next();
            }
            '"' if quoted => quoted = false,
            '"' if cell.is_empty() => quoted = true,
            c if c == sep && !quoted => row.push(std::mem::take(&mut cell)),
            '\r' if !quoted => {}
            '\n' if !quoted => {
                row.push(std::mem::take(&mut cell));
                rows.push(std::mem::take(&mut row));
            }
            c => cell.push(c),
        }
    }
    if !cell.is_empty() || !row.is_empty() {
        row.push(cell);
        rows.push(row);
    }
    rows.retain(|r| r.iter().any(|c| !c.trim().is_empty()));
    rows
}

fn safe_name(s: &str) -> String {
    let t: String = s
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " -_.".contains(c) {
                c
            } else {
                '-'
            }
        })
        .collect();
    t.trim().trim_matches('.').chars().take(80).collect()
}

fn mail_merge(
    files: Vec<(String, Vec<u8>)>,
    name_col: &str,
    one_file: bool,
    keep_form: bool,
    mut tick: impl FnMut(usize),
) -> Result<Out, Error> {
    let (pdf, table) = match (
        files
            .iter()
            .find(|f| f.1.starts_with(b"%PDF") || f.0.to_lowercase().ends_with(".pdf")),
        files
            .iter()
            .find(|f| !f.0.to_lowercase().ends_with(".pdf") && !f.1.starts_with(b"%PDF")),
    ) {
        (Some(p), Some(t)) if files.len() == 2 => (p.clone(), t.clone()),
        _ => return user("Pick two files: the PDF form and the CSV with one row for each copy."),
    };
    let tpl = load(&pdf.1, "")?;
    let names: Vec<String> = fields(&tpl)
        .into_iter()
        .filter(|f| !matches!(f.kind, "button" | "signature"))
        .map(|f| f.name)
        .collect();
    if names.is_empty() {
        return user(
            "This PDF has no form fields to fill. Add boxes with PDF Form Builder first, named like the CSV's columns.",
        );
    }
    let rows = csv(&String::from_utf8_lossy(&table.1));
    let Some((head, body)) = rows.split_first() else {
        return user("The CSV is empty.");
    };
    if body.is_empty() {
        return user("The CSV has a header but no rows.");
    }
    let head: Vec<String> = head.iter().map(|h| h.trim().to_string()).collect();
    let key = |s: &str| s.trim().to_lowercase();
    let known: HashSet<String> = names
        .iter()
        .flat_map(|n| [key(n), key(n.rsplit('.').next().unwrap_or(n))])
        .collect();
    let matched: Vec<&String> = head.iter().filter(|h| known.contains(&key(h))).collect();
    if matched.is_empty() {
        return user(format!(
            "No CSV column matches a field. The fields are: {}.",
            names.join(", ")
        ));
    }
    let name_ix = head
        .iter()
        .position(|h| key(h) == key(name_col))
        .or(name_col.is_empty().then_some(0));
    let mut parts = Vec::new();
    let mut seen_names = HashSet::new();
    for (k, row) in body.iter().enumerate() {
        let values: BTreeMap<String, String> = head
            .iter()
            .zip(row)
            .filter(|(h, _)| known.contains(&key(h)))
            .map(|(h, v)| (h.clone(), v.clone()))
            .collect();
        let mut d = load(&pdf.1, "")?;
        fill(&mut d, &values)?;
        let mut bytes = save(&mut d, None)?;
        if !keep_form {
            bytes = flat(&bytes)?;
        }
        let base = name_ix
            .and_then(|i| row.get(i))
            .map(|s| safe_name(s))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| format!("{}-{}", crate::pdf::stem(&pdf.0), k + 1));
        let mut name = format!("{base}.pdf");
        let mut n = 2;
        while !seen_names.insert(name.to_lowercase()) {
            name = format!("{base}-{n}.pdf");
            n += 1;
        }
        parts.push((name, bytes));
        tick(k + 1);
    }
    let unused: Vec<&String> = head.iter().filter(|h| !known.contains(&key(h))).collect();
    let mut note = format!(
        "{} {} made from {}.",
        parts.len(),
        if parts.len() == 1 { "copy" } else { "copies" },
        crate::pdf::stem(&table.0)
    );
    if !unused.is_empty() {
        let _ = write!(
            note,
            " Columns with no matching field: {}.",
            unused
                .iter()
                .map(|s| s.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
    if one_file {
        let merged = crate::pdf::combine(
            &Op::Merge {
                name: format!("{}-merged", crate::pdf::stem(&pdf.0)),
                bookmarks: true,
            },
            parts,
            NOOP,
        )?;
        return Ok(Out {
            files: merged.files,
            text: Some(note),
        });
    }
    Ok(Out {
        files: parts.into_iter().map(|(n, b)| (n, b, PDF)).collect(),
        text: Some(note),
    })
}

// ---------- the ops ----------

pub fn each(op: &Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    match op {
        Op::Describe => {
            let mut d = load(b, "")?;
            Ok(Out {
                files: vec![],
                text: Some(describe(&mut d)?),
            })
        }
        Op::Find { query, case } => {
            if query.trim().is_empty() {
                return user("Type what to look for.");
            }
            let boxes = crate::pdfm::find_boxes(b, &[query.trim().to_string()], *case)?;
            let mut d = load(b, "")?;
            let (_, ids) = flatten(&mut d)?;
            let hits: Vec<_> = boxes
                .iter()
                .enumerate()
                .flat_map(|(i, bx)| bx.iter().map(move |r| (i, *r)).collect::<Vec<_>>())
                .map(|(i, r)| json!({"page": i + 1, "rect": rect_seen(&d, ids[i], r)}))
                .collect();
            Ok(Out {
                files: vec![],
                text: Some(json!({"hits": hits}).to_string()),
            })
        }
        Op::Fill {
            values,
            flatten: flat_it,
        } => {
            let mut d = load(b, "")?;
            if fields(&d).is_empty() {
                return user(
                    "This PDF has no form fields to fill. To type on it anyway, use PDF Editor.",
                );
            }
            let (n, missing) = fill(&mut d, values)?;
            let mut out = save(&mut d, None)?;
            if *flat_it {
                out = flat(&out)?;
            }
            let mut note = format!(
                "{n} {} filled{}.",
                if n == 1 { "field" } else { "fields" },
                if *flat_it { " and flattened" } else { "" }
            );
            if !missing.is_empty() {
                let _ = write!(note, " Not found: {}.", missing.join(", "));
            }
            Ok(Out {
                files: vec![(pdf_name(name, "-filled"), out, PDF)],
                text: Some(note),
            })
        }
        Op::AddFields { fields: list } => {
            let mut d = load(b, "")?;
            let n = add_fields(&mut d, list)?;
            Ok(Out {
                files: vec![(pdf_name(name, "-form"), save(&mut d, None)?, PDF)],
                text: Some(format!(
                    "{n} {} added.",
                    if n == 1 { "field" } else { "fields" }
                )),
            })
        }
        Op::Draw { items, annots } => {
            let mut d = load(b, "")?;
            draw(&mut d, items, *annots)?;
            Ok(Out {
                files: vec![(
                    pdf_name(name, if *annots { "-annotated" } else { "-edited" }),
                    save(&mut d, None)?,
                    PDF,
                )],
                text: None,
            })
        }
        Op::Arrange { pages } => {
            let mut d = load(b, "")?;
            arrange(&mut d, pages)?;
            Ok(Out {
                files: vec![(pdf_name(name, "-arranged"), save(&mut d, None)?, PDF)],
                text: None,
            })
        }
        _ => unreachable!("not an editor op"),
    }
}

pub fn combine(
    op: &Op,
    files: Vec<(String, Vec<u8>)>,
    tick: impl FnMut(usize),
) -> Result<Out, Error> {
    match op {
        Op::MailMerge {
            name,
            one_file,
            keep_form,
        } => mail_merge(files, name, *one_file, *keep_form, tick),
        _ => unreachable!("not a combined editor op"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pdf::mul;

    #[test]
    fn csv_and_geometry() {
        assert_eq!(
            csv("a,b\n\"x, y\",\"say \"\"hi\"\"\"\r\n\n1,2"),
            vec![vec!["a", "b"], vec!["x, y", "say \"hi\""], vec!["1", "2"]]
        );
        assert_eq!(csv("a;b\n1;2"), vec![vec!["a", "b"], vec!["1", "2"]]);
        assert_eq!(da_parts("/Helv 10 Tf 0 0 1 rg"), (10.0, "0 0 1 rg".into()));
        assert_eq!(da_parts("/Helv 0 Tf"), (0.0, "0 g".into()));
        assert!(truthy("Yes", "") && truthy("on", "On") && !truthy("no", "Yes"));
        assert_eq!(safe_name("Asha / Rao?"), "Asha - Rao-");
        let m = seen([0.0, 0.0, 200.0, 100.0], 90);
        let back = mul(m, invert(m));
        assert!((back[0] - 1.0).abs() < 1e-4 && back[4].abs() < 1e-3);
    }
}
