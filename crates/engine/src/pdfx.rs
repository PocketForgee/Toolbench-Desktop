//! PDF exports: pages as pictures, text with its headings, lists and tables, the pictures inside,
//! links and highlights; and the fixes that need a reader (flatten, repair, dark pages).

use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;
use std::hash::{Hash, Hasher};

use image::RgbaImage;
use lopdf::{Dictionary, Document, Object, ObjectId, dictionary};
use pdfium_render::prelude::{
    PdfDocument, PdfFontWeight, PdfPage, PdfPageObject, PdfPageObjectsCommon, PdfRect,
    PdfRenderConfig,
};

use crate::Error;
use crate::image::Format;
use crate::pdf::{
    Op, Out, Part, lo, load, page_box, parse_pages, pdf_name, pdfium_err, save, stem, text_of,
    user, with_pdfium,
};

const PDF: &str = "application/pdf";

fn plural(n: usize, one: &str) -> String {
    format!("{} {one}{}", group(n), if n == 1 { "" } else { "s" })
}

/// 12345 → "12,345".
pub(crate) fn group(n: usize) -> String {
    let s = n.to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(c);
    }
    out
}

fn numbered(name: &str, k: usize, n: usize, ext: &str) -> String {
    let w = n.to_string().len();
    format!("{}-{:0w$}.{ext}", stem(name), k + 1)
}

fn page_at<'a>(doc: &'a PdfDocument, i: usize) -> Result<PdfPage<'a>, Error> {
    doc.pages().get(i as _).map_err(pdfium_err)
}

/// A page drawn on white, `dpi` dots an inch.
pub(crate) fn draw(page: &PdfPage, dpi: f32) -> Result<RgbaImage, Error> {
    let cfg = PdfRenderConfig::new()
        .scale_page_by_factor(dpi / 72.0)
        .set_maximum_width(10_000)
        .set_maximum_height(14_000)
        .render_form_data(true);
    let bmp = page.render_with_config(&cfg).map_err(pdfium_err)?;
    Ok(bmp.as_image().map_err(pdfium_err)?.to_rgba8())
}

fn format_of(s: &str) -> Result<Format, Error> {
    match s {
        "jpg" | "jpeg" => Ok(Format::Jpg),
        "png" => Ok(Format::Png),
        "webp" => Ok(Format::Webp),
        _ => user("Pick JPG, PNG or WebP."),
    }
}

/// The picture cut to what isn't white, with a little room kept round it.
fn trim(img: RgbaImage) -> RgbaImage {
    let (w, h) = img.dimensions();
    let ink = |p: &image::Rgba<u8>| p[0] < 245 || p[1] < 245 || p[2] < 245;
    let (mut x0, mut y0, mut x1, mut y1) = (w, h, 0, 0);
    for (x, y, p) in img.enumerate_pixels() {
        if ink(p) {
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
    }
    if x1 < x0 || y1 < y0 {
        return img;
    }
    let pad = (w.min(h) / 50).max(4);
    let (x0, y0) = (x0.saturating_sub(pad), y0.saturating_sub(pad));
    let (x1, y1) = ((x1 + pad).min(w - 1), (y1 + pad).min(h - 1));
    image::imageops::crop_imm(&img, x0, y0, x1 - x0 + 1, y1 - y0 + 1).to_image()
}

// ---------- text with its layout ----------

struct Glyph {
    c: char,
    x0: f32,
    x1: f32,
    y: f32,
    size: f32,
    bold: bool,
    space: bool,
}

/// One line of a page: its baseline, where it starts, its type size, and its cells
/// (runs of words split by gaps wide enough to be columns).
#[derive(Debug, Clone)]
pub(crate) struct Line {
    pub y: f32,
    pub x0: f32,
    pub size: f32,
    pub bold: bool,
    pub cells: Vec<(f32, String)>,
}

impl Line {
    pub fn text(&self) -> String {
        self.cells
            .iter()
            .map(|c| c.1.as_str())
            .collect::<Vec<_>>()
            .join(" ")
    }
}

fn heavy(c: &pdfium_render::prelude::PdfPageTextChar) -> bool {
    match c.font_weight() {
        Some(
            PdfFontWeight::Weight600
            | PdfFontWeight::Weight700Bold
            | PdfFontWeight::Weight800
            | PdfFontWeight::Weight900,
        ) => true,
        Some(PdfFontWeight::Custom(v)) => v >= 600,
        _ => {
            let n = c.font_name().to_lowercase();
            n.contains("bold") || n.contains("black") || n.contains("heavy")
        }
    }
}

fn to_line(g: &mut Vec<Glyph>, out: &mut Vec<Line>) {
    if g.is_empty() {
        return;
    }
    let mut sizes: Vec<f32> = g.iter().map(|x| x.size).collect();
    sizes.sort_by(f32::total_cmp);
    let size = sizes[sizes.len() / 2].max(1.0);
    let mut cells: Vec<(f32, String)> = Vec::new();
    let mut prev: Option<&Glyph> = None;
    for x in g.iter() {
        let gap = prev.map(|p| x.x0 - p.x1).unwrap_or(0.0);
        if prev.is_none() || gap > 1.2 * size {
            cells.push((x.x0, String::new()));
        } else if x.space || gap > 0.2 * size {
            cells.last_mut().unwrap().1.push(' ');
        }
        cells.last_mut().unwrap().1.push(x.c);
        prev = Some(x);
    }
    let bold = g.iter().filter(|x| !x.c.is_whitespace()).all(|x| x.bold);
    out.push(Line {
        y: g[0].y,
        x0: g[0].x0,
        size,
        bold,
        cells: cells
            .into_iter()
            .map(|(x, t)| (x, t.trim().to_string()))
            .filter(|c| !c.1.is_empty())
            .collect(),
    });
    g.clear();
}

/// A page's lines in reading order, as PDFium gives the characters.
pub(crate) fn lines(page: &PdfPage) -> Result<Vec<Line>, Error> {
    let text = page.text().map_err(pdfium_err)?;
    let mut out = Vec::new();
    let mut cur: Vec<Glyph> = Vec::new();
    let mut space = false;
    for ch in text.chars().iter() {
        let Some(c) = ch.unicode_char() else { continue };
        if c == '\r' || c == '\n' {
            to_line(&mut cur, &mut out);
            space = false;
            continue;
        }
        if c.is_whitespace() {
            space = true;
            continue;
        }
        let Ok(r) = ch.loose_bounds() else { continue };
        let size = ch.scaled_font_size().value.max(r.height().value * 0.8);
        let y = ch
            .origin()
            .map(|(_, y)| y.value)
            .unwrap_or(r.bottom().value);
        if let Some(last) = cur.last()
            && (y - last.y).abs() > size.max(last.size) * 0.6
        {
            to_line(&mut cur, &mut out);
            space = false;
        }
        cur.push(Glyph {
            c,
            x0: r.left().value,
            x1: r.right().value,
            y,
            size,
            bold: heavy(&ch),
            space,
        });
        space = false;
    }
    to_line(&mut cur, &mut out);
    out.retain(|l| !l.cells.is_empty());
    Ok(out)
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Block {
    Heading(u8, String),
    Para(String),
    Item(bool, String),
    Table(Vec<Vec<String>>),
    /// The start of page k (from 1), after the first.
    Page(usize),
}

fn list_start(t: &str) -> Option<(bool, String)> {
    let t = t.trim_start();
    let mut cs = t.chars();
    let first = cs.next()?;
    if "•●▪◦‣-*–·■□➢►".contains(first) {
        let rest = cs.as_str();
        if rest.starts_with(' ') || first != '-' && first != '*' {
            let rest = rest.trim();
            return (!rest.is_empty()).then(|| (false, rest.to_string()));
        }
    }
    let digits = t.chars().take_while(|c| c.is_ascii_digit()).count();
    if (1..=3).contains(&digits) {
        let rest = &t[digits..];
        if let Some(r) = rest.strip_prefix(['.', ')'])
            && r.starts_with(' ')
        {
            return Some((true, r.trim().to_string()));
        }
    }
    None
}

fn join(acc: &mut String, next: &str) {
    if acc.ends_with('-')
        && !acc.ends_with(" -")
        && next.chars().next().is_some_and(char::is_lowercase)
    {
        acc.pop();
        acc.push_str(next);
    } else {
        if !acc.is_empty() {
            acc.push(' ');
        }
        acc.push_str(next);
    }
}

/// Lines of rows with two or more cells, lined up under the widest row's columns.
fn table(rows: &[&Line]) -> Vec<Vec<String>> {
    let widest = rows.iter().max_by_key(|l| l.cells.len()).unwrap();
    let anchors: Vec<f32> = widest.cells.iter().map(|c| c.0).collect();
    rows.iter()
        .map(|l| {
            let mut row = vec![String::new(); anchors.len()];
            for (x, t) in &l.cells {
                let k = anchors
                    .iter()
                    .enumerate()
                    .min_by(|a, b| (a.1 - x).abs().total_cmp(&(b.1 - x).abs()))
                    .map(|a| a.0)
                    .unwrap_or(0);
                join(&mut row[k], t);
            }
            row
        })
        .collect()
}

/// Headings, paragraphs, list items and tables, read from the lines' sizes, weights and gaps.
pub(crate) fn blocks(pages: &[Vec<Line>]) -> Vec<Block> {
    // The body size: the size most of the text is set in.
    let mut sized: Vec<(f32, usize)> = pages
        .iter()
        .flatten()
        .map(|l| (l.size, l.text().chars().count()))
        .collect();
    sized.sort_by(|a, b| a.0.total_cmp(&b.0));
    let total: usize = sized.iter().map(|s| s.1).sum();
    let mut run = 0;
    let body = sized
        .iter()
        .find(|s| {
            run += s.1;
            run * 2 >= total
        })
        .map(|s| s.0)
        .unwrap_or(10.0);
    let level = |l: &Line| -> Option<u8> {
        let t = l.text();
        if l.size >= body * 1.5 {
            Some(1)
        } else if l.size >= body * 1.25 {
            Some(2)
        } else if l.size >= body * 1.1
            || l.bold && t.chars().count() <= 90 && !t.ends_with(['.', ',', ';', ':'])
        {
            Some(3)
        } else {
            None
        }
    };
    let mut out = Vec::new();
    for (pi, page) in pages.iter().enumerate() {
        if pi > 0 {
            out.push(Block::Page(pi + 1));
        }
        let mut i = 0;
        while i < page.len() {
            let l = &page[i];
            let close = |a: &Line, b: &Line| (a.y - b.y).abs() <= 1.9 * a.size.max(b.size);
            // A table: two or more lines in a row with columns.
            if l.cells.len() >= 2 {
                let mut j = i + 1;
                while j < page.len() && page[j].cells.len() >= 2 && close(&page[j - 1], &page[j]) {
                    j += 1;
                }
                if j - i >= 2 {
                    let rows: Vec<&Line> = page[i..j].iter().collect();
                    out.push(Block::Table(table(&rows)));
                    i = j;
                    continue;
                }
            }
            let text = l.text();
            if let Some(h) = level(l) {
                let mut t = text;
                let mut j = i + 1;
                while j < page.len()
                    && level(&page[j]) == Some(h)
                    && (page[j].size - l.size).abs() < 0.5
                    && close(&page[j - 1], &page[j])
                    && h < 3
                {
                    join(&mut t, &page[j].text());
                    j += 1;
                }
                out.push(Block::Heading(h, t));
                i = j;
                continue;
            }
            if let Some((ordered, mut t)) = list_start(&text) {
                let mut j = i + 1;
                while j < page.len()
                    && list_start(&page[j].text()).is_none()
                    && level(&page[j]).is_none()
                    && page[j].x0 > l.x0 + l.size * 0.5
                    && close(&page[j - 1], &page[j])
                {
                    join(&mut t, &page[j].text());
                    j += 1;
                }
                out.push(Block::Item(ordered, t));
                i = j;
                continue;
            }
            let mut t = text;
            let mut j = i + 1;
            while j < page.len() {
                let n = &page[j];
                if level(n).is_some()
                    || n.cells.len() >= 2
                    || list_start(&n.text()).is_some()
                    || (n.size - l.size).abs() > l.size * 0.15
                    || !close(&page[j - 1], n)
                {
                    break;
                }
                join(&mut t, &n.text());
                j += 1;
            }
            out.push(Block::Para(t));
            i = j;
        }
    }
    out
}

pub(crate) fn read_blocks(b: &[u8]) -> Result<Vec<Block>, Error> {
    let pages = with_pdfium(b, "", |doc| {
        doc.pages()
            .iter()
            .map(|p| lines(&p))
            .collect::<Result<Vec<_>, _>>()
    })?;
    if pages.iter().all(Vec::is_empty) {
        return no_text();
    }
    Ok(blocks(&pages))
}

fn no_text<T>() -> Result<T, Error> {
    user("This PDF has no text to read: its pages are pictures, like a scan.")
}

fn md_cell(s: &str) -> String {
    s.replace('|', "\\|")
}

pub(crate) fn markdown(blocks: &[Block]) -> String {
    let mut out = String::new();
    let mut prev_item = false;
    for b in blocks {
        let item = matches!(b, Block::Item(..));
        if !out.is_empty() && !(item && prev_item) {
            out.push('\n');
        }
        match b {
            Block::Heading(l, t) => {
                let _ = writeln!(out, "{} {t}", "#".repeat(*l as usize));
            }
            Block::Para(t) => {
                // A line that would read as Markdown syntax is kept as text.
                let t = if t.starts_with(['#', '>', '|']) || list_start(t).is_some() {
                    format!("\\{t}")
                } else {
                    t.clone()
                };
                let _ = writeln!(out, "{t}");
            }
            Block::Item(o, t) => {
                let _ = writeln!(out, "{} {t}", if *o { "1." } else { "-" });
            }
            Block::Table(rows) => {
                for (k, r) in rows.iter().enumerate() {
                    let cells: Vec<String> = r.iter().map(|c| md_cell(c)).collect();
                    let _ = writeln!(out, "| {} |", cells.join(" | "));
                    if k == 0 {
                        let _ = writeln!(out, "|{}", "---|".repeat(r.len()));
                    }
                }
            }
            Block::Page(_) => {
                let _ = writeln!(out, "---");
            }
        }
        prev_item = item;
    }
    out
}

pub(crate) fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub(crate) fn html(title: &str, blocks: &[Block]) -> String {
    let mut out = format!(
        "<!doctype html>\n<html>\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>{}</title>\n<style>\nbody{{max-width:46rem;margin:2rem auto;padding:0 1rem;font:16px/1.55 system-ui,sans-serif;color:#222}}\ntable{{border-collapse:collapse;margin:1rem 0}}\ntd,th{{border:1px solid #ccc;padding:.3rem .6rem;text-align:left;vertical-align:top}}\nhr{{border:0;border-top:1px dashed #bbb;margin:2.5rem 0}}\n</style>\n</head>\n<body>\n<section id=\"page-1\">\n",
        esc(title)
    );
    let mut list: Option<bool> = None;
    let close = |out: &mut String, list: &mut Option<bool>| {
        if let Some(o) = list.take() {
            out.push_str(if o { "</ol>\n" } else { "</ul>\n" });
        }
    };
    for b in blocks {
        if let Block::Item(o, t) = b {
            if list != Some(*o) {
                close(&mut out, &mut list);
                out.push_str(if *o { "<ol>\n" } else { "<ul>\n" });
                list = Some(*o);
            }
            let _ = writeln!(out, "<li>{}</li>", esc(t));
            continue;
        }
        close(&mut out, &mut list);
        match b {
            Block::Heading(l, t) => {
                let _ = writeln!(out, "<h{l}>{}</h{l}>", esc(t));
            }
            Block::Para(t) => {
                let _ = writeln!(out, "<p>{}</p>", esc(t));
            }
            Block::Table(rows) => {
                out.push_str("<table>\n");
                for (k, r) in rows.iter().enumerate() {
                    let tag = if k == 0 { "th" } else { "td" };
                    out.push_str("<tr>");
                    for c in r {
                        let _ = write!(out, "<{tag}>{}</{tag}>", esc(c));
                    }
                    out.push_str("</tr>\n");
                }
                out.push_str("</table>\n");
            }
            Block::Page(k) => {
                let _ = writeln!(out, "</section>\n<hr>\n<section id=\"page-{k}\">");
            }
            Block::Item(..) => {}
        }
    }
    close(&mut out, &mut list);
    out.push_str("</section>\n</body>\n</html>\n");
    out
}

// ---------- counting and finding ----------

fn cjk(c: char) -> bool {
    matches!(c as u32, 0x3040..=0x30FF | 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xAC00..=0xD7AF | 0xF900..=0xFAFF)
}

/// Words as people count them: runs of letters or digits; each CJK character counts as one.
pub(crate) fn word_count(s: &str) -> usize {
    let (mut n, mut in_word, mut alnum) = (0, false, false);
    for c in s.chars() {
        if cjk(c) {
            n += usize::from(in_word && alnum) + 1;
            in_word = false;
            alnum = false;
        } else if c.is_whitespace() {
            n += usize::from(in_word && alnum);
            in_word = false;
            alnum = false;
        } else {
            in_word = true;
            alnum |= c.is_alphanumeric();
        }
    }
    n + usize::from(in_word && alnum)
}

fn minutes(words: usize, per_min: usize) -> String {
    let m = words.div_ceil(per_min);
    if words == 0 {
        "none".into()
    } else if m < 60 {
        format!("about {m} min")
    } else {
        format!("about {} h {} min", m / 60, m % 60)
    }
}

fn words_report(pages: &[String]) -> String {
    let counts: Vec<usize> = pages.iter().map(|p| word_count(p)).collect();
    let words: usize = counts.iter().sum();
    let chars: usize = pages
        .iter()
        .map(|p| p.chars().filter(|c| *c != '\n').count())
        .sum();
    let bare: usize = pages
        .iter()
        .map(|p| p.chars().filter(|c| !c.is_whitespace()).count())
        .sum();
    let empty = counts.iter().filter(|c| **c == 0).count();
    let mut t = format!(
        "Words: {}\nCharacters: {} ({} without spaces)\nPages: {}",
        group(words),
        group(chars),
        group(bare),
        group(pages.len())
    );
    if empty > 0 {
        let _ = write!(t, " ({} without text)", group(empty));
    }
    if let Some((k, most)) = counts.iter().enumerate().max_by_key(|c| *c.1)
        && pages.len() > 1
    {
        let _ = write!(
            t,
            "\nMost words on a page: {} (page {})\nAverage a page: {}",
            group(*most),
            k + 1,
            group(words / pages.len().max(1))
        );
    }
    let _ = write!(
        t,
        "\nReading time: {}\nSpeaking time: {}",
        minutes(words, 230),
        minutes(words, 130)
    );
    t
}

fn find(pages: &[String], query: &str, case: bool, whole: bool) -> Result<String, Error> {
    let q: Vec<char> = query.trim().chars().collect();
    if q.is_empty() {
        return user("Type what to look for.");
    }
    let fold = |c: char| {
        if case {
            c
        } else {
            c.to_lowercase().next().unwrap_or(c)
        }
    };
    let q: Vec<char> = q.into_iter().map(fold).collect();
    let mut hits = Vec::new();
    for (pi, text) in pages.iter().enumerate() {
        let raw: Vec<char> = text
            .chars()
            .map(|c| if c == '\n' { ' ' } else { c })
            .collect();
        let low: Vec<char> = raw.iter().map(|c| fold(*c)).collect();
        let mut i = 0;
        while i + q.len() <= low.len() {
            if low[i..i + q.len()] == q[..] {
                let edge = |k: Option<&char>| k.is_none_or(|c| !c.is_alphanumeric());
                if !whole
                    || edge(i.checked_sub(1).and_then(|k| raw.get(k))) && edge(raw.get(i + q.len()))
                {
                    let a = i.saturating_sub(40);
                    let z = (i + q.len() + 40).min(raw.len());
                    let s: String = raw[a..z].iter().collect();
                    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
                    hits.push(format!(
                        "p.{}  {}{s}{}",
                        pi + 1,
                        if a > 0 { "…" } else { "" },
                        if z < raw.len() { "…" } else { "" }
                    ));
                    i += q.len();
                    continue;
                }
            }
            i += 1;
        }
    }
    if hits.is_empty() {
        return Ok("No matches.".into());
    }
    let on: HashSet<&str> = hits.iter().map(|h| h.split("  ").next().unwrap()).collect();
    Ok(format!(
        "{} on {}\n\n{}",
        plural(hits.len(), "match").replace("matchs", "matches"),
        plural(on.len(), "page"),
        hits.join("\n")
    ))
}

// ---------- annotations ----------

fn annots(d: &Document, page: ObjectId) -> Vec<(ObjectId, Dictionary)> {
    let arr = match d
        .get_dictionary(page)
        .ok()
        .and_then(|p| p.get(b"Annots").ok())
    {
        Some(Object::Array(a)) => a.clone(),
        Some(Object::Reference(r)) => d
            .get_object(*r)
            .ok()
            .and_then(|o| o.as_array().ok().cloned())
            .unwrap_or_default(),
        _ => vec![],
    };
    arr.iter()
        .filter_map(|o| {
            let id = o.as_reference().ok()?;
            Some((id, d.get_dictionary(id).ok()?.clone()))
        })
        .collect()
}

fn subtype(a: &Dictionary) -> String {
    a.get(b"Subtype")
        .and_then(Object::as_name)
        .map(|n| String::from_utf8_lossy(n).into_owned())
        .unwrap_or_default()
}

fn resolve<'a>(d: &'a Document, o: &'a Object) -> &'a Object {
    match o {
        Object::Reference(r) => d.get_object(*r).unwrap_or(o),
        o => o,
    }
}

fn dest_text(d: &Document, o: &Object, pages: &HashMap<ObjectId, usize>) -> String {
    match resolve(d, o) {
        Object::Array(a) => match a.first() {
            Some(Object::Reference(r)) => pages
                .get(r)
                .map(|k| format!("page {k}"))
                .unwrap_or_else(|| "a page".into()),
            Some(Object::Integer(k)) => format!("page {}", k + 1),
            _ => "a page".into(),
        },
        Object::Dictionary(dd) => dd
            .get(b"D")
            .map(|x| dest_text(d, x, pages))
            .unwrap_or_else(|_| "a page".into()),
        o @ (Object::Name(_) | Object::String(..)) => format!("the place \"{}\"", text_of(o)),
        _ => "a page".into(),
    }
}

/// A link's target, as people read it.
fn link_target(
    d: &Document,
    a: &Dictionary,
    pages: &HashMap<ObjectId, usize>,
) -> Option<(bool, String)> {
    if let Ok(dest) = a.get(b"Dest") {
        return Some((false, format!("→ {}", dest_text(d, dest, pages))));
    }
    let act = match a.get(b"A").map(|o| resolve(d, o)) {
        Ok(Object::Dictionary(x)) => x,
        _ => return None,
    };
    let s = act.get(b"S").and_then(Object::as_name).unwrap_or(b"");
    let file = |k: &[u8]| {
        act.get(k).map(|f| match resolve(d, f) {
            Object::Dictionary(fs) => fs
                .get(b"UF")
                .or(fs.get(b"F"))
                .map(text_of)
                .unwrap_or_default(),
            f => text_of(f),
        })
    };
    match s {
        b"URI" => act.get(b"URI").ok().map(|u| (true, text_of(u))),
        b"GoTo" => act
            .get(b"D")
            .ok()
            .map(|x| (false, format!("→ {}", dest_text(d, x, pages)))),
        b"GoToR" => Some((
            false,
            format!("→ the file {}", file(b"F").unwrap_or_default()),
        )),
        b"Launch" => Some((false, format!("opens {}", file(b"F").unwrap_or_default()))),
        b"Named" => act
            .get(b"N")
            .ok()
            .map(|n| (false, format!("→ {} page", text_of(n).to_lowercase()))),
        _ => None,
    }
}

/// Web addresses written in text: http(s):// and www. words.
fn urls_in(s: &str) -> Vec<String> {
    s.split_whitespace()
        .filter_map(|w| {
            let w = w.trim_start_matches(['(', '<', '[', '"', '\'']);
            let w = w.trim_end_matches(['.', ',', ';', ':', ')', '>', ']', '"', '\'', '!', '?']);
            let lw = w.to_lowercase();
            (lw.starts_with("http://")
                || lw.starts_with("https://")
                || lw.starts_with("www.") && w.len() > 6)
                .then(|| w.to_string())
        })
        .collect()
}

fn links(d: &Document, written: Option<&[String]>) -> String {
    let ids = d.get_pages();
    let pages: HashMap<ObjectId, usize> = ids.iter().map(|(k, id)| (*id, *k as usize)).collect();
    let (mut rows, mut web, mut inner) = (Vec::new(), 0, 0);
    let mut known = HashSet::new();
    for (k, id) in &ids {
        for (_, a) in annots(d, *id) {
            if subtype(&a) != "Link" {
                continue;
            }
            if let Some((is_web, t)) = link_target(d, &a, &pages) {
                if is_web {
                    web += 1;
                    known.insert(t.trim_end_matches('/').to_lowercase());
                } else {
                    inner += 1;
                }
                rows.push(format!("p.{k}  {t}"));
            }
        }
    }
    let mut t = format!(
        "{} ({web} to the web, {inner} inside or to files)",
        plural(rows.len(), "link")
    );
    if !rows.is_empty() {
        let _ = write!(t, "\n\n{}", rows.join("\n"));
    }
    if let Some(texts) = written {
        let mut extra = Vec::new();
        for (k, p) in texts.iter().enumerate() {
            for u in urls_in(p) {
                let key = u.trim_end_matches('/').to_lowercase();
                let full = if key.starts_with("www.") {
                    format!("http://{key}")
                } else {
                    key.clone()
                };
                if !known.contains(&key) && !known.contains(&full) && known.insert(key) {
                    extra.push(format!("p.{}  {u}", k + 1));
                }
            }
        }
        if !extra.is_empty() {
            let _ = write!(
                t,
                "\n\nWritten in the text, not clickable ({}):\n{}",
                extra.len(),
                extra.join("\n")
            );
        }
    }
    t
}

fn mark_kind(s: &str) -> Option<&'static str> {
    Some(match s {
        "Highlight" => "Highlight",
        "Underline" => "Underline",
        "StrikeOut" => "Struck out",
        "Squiggly" => "Squiggly underline",
        "Text" => "Note",
        "FreeText" => "Text box",
        _ => return None,
    })
}

fn quads(a: &Dictionary) -> Vec<[f32; 4]> {
    let nums: Vec<f32> = match a.get(b"QuadPoints") {
        Ok(Object::Array(v)) => v.iter().filter_map(|o| o.as_float().ok()).collect(),
        _ => vec![],
    };
    nums.as_chunks::<8>()
        .0
        .iter()
        .map(|q| {
            let xs = [q[0], q[2], q[4], q[6]];
            let ys = [q[1], q[3], q[5], q[7]];
            [
                xs.iter().copied().fold(f32::MAX, f32::min),
                ys.iter().copied().fold(f32::MAX, f32::min),
                xs.iter().copied().fold(f32::MIN, f32::max),
                ys.iter().copied().fold(f32::MIN, f32::max),
            ]
        })
        .collect()
}

/// (page index, kind, quads, note, top edge).
type Mark = (usize, &'static str, Vec<[f32; 4]>, String, f32);

fn highlights(b: &[u8], name: &str) -> Result<Out, Error> {
    let d = load(b, "")?;
    // (page index, kind, quads, note, top)
    let mut marks: Vec<Mark> = Vec::new();
    for (k, id) in d.get_pages() {
        for (_, a) in annots(&d, id) {
            let Some(kind) = mark_kind(&subtype(&a)) else {
                continue;
            };
            let note = a.get(b"Contents").map(text_of).unwrap_or_default();
            let q = quads(&a);
            let top = q
                .iter()
                .map(|r| r[3])
                .fold(f32::MIN, f32::max)
                .max(match a.get(b"Rect") {
                    Ok(Object::Array(r)) => r.get(3).and_then(|o| o.as_float().ok()).unwrap_or(0.0),
                    _ => 0.0,
                });
            marks.push((k as usize - 1, kind, q, note.trim().to_string(), top));
        }
    }
    if marks.is_empty() {
        return user("This PDF has no highlights or notes.");
    }
    marks.sort_by(|a, b| a.0.cmp(&b.0).then(b.4.total_cmp(&a.4)));
    let texts: Vec<String> = with_pdfium(b, "", |doc| {
        marks
            .iter()
            .map(|(pi, _, q, _, _)| {
                if q.is_empty() {
                    return Ok(String::new());
                }
                let p = page_at(doc, *pi)?;
                let t = p.text().map_err(pdfium_err)?;
                Ok(q.iter()
                    .map(|r| t.inside_rect(PdfRect::new_from_values(r[1], r[0], r[3], r[2])))
                    .collect::<Vec<_>>()
                    .join(" ")
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join(" "))
            })
            .collect()
    })?;
    let mut out = format!("# Highlights and notes in {}\n", stem(name));
    let mut page = usize::MAX;
    for ((pi, kind, _, note, _), text) in marks.iter().zip(&texts) {
        if *pi != page {
            page = *pi;
            let _ = write!(out, "\n## Page {}\n", pi + 1);
        }
        out.push('\n');
        if !text.is_empty() {
            let _ = writeln!(out, "> {text}");
            if *kind != "Highlight" {
                let _ = writeln!(out, "({})", kind.to_lowercase());
            }
        }
        if !note.is_empty() {
            let _ = writeln!(
                out,
                "{}: {}",
                if text.is_empty() { *kind } else { "Note" },
                note.replace('\n', " ")
            );
        } else if text.is_empty() {
            let _ = writeln!(out, "{kind} (empty)");
        }
    }
    Ok(Out {
        files: vec![(
            format!("{}-highlights.md", stem(name)),
            out.clone().into_bytes(),
            "text/markdown",
        )],
        text: Some(out),
    })
}

/// Takes marks off the pages; links and form fields stay when asked.
fn unannotate(
    d: &mut Document,
    keep_links: bool,
    keep_forms: bool,
) -> Result<Vec<(String, usize)>, Error> {
    let mut gone: HashMap<String, usize> = HashMap::new();
    for (_, id) in d.get_pages() {
        let list = annots(d, id);
        if list.is_empty() {
            continue;
        }
        let mut kept = Vec::new();
        for (aid, a) in &list {
            let s = subtype(a);
            if s == "Link" && keep_links || s == "Widget" && keep_forms {
                kept.push(Object::Reference(*aid));
            } else if s != "Popup" {
                *gone.entry(s).or_default() += 1;
            }
        }
        let page = d.get_dictionary_mut(id).map_err(lo)?;
        if kept.is_empty() {
            page.remove(b"Annots");
        } else {
            page.set("Annots", kept);
        }
    }
    if !keep_forms && gone.contains_key("Widget") {
        let root = d
            .trailer
            .get(b"Root")
            .and_then(Object::as_reference)
            .map_err(lo)?;
        d.get_dictionary_mut(root).map_err(lo)?.remove(b"AcroForm");
    }
    let mut v: Vec<(String, usize)> = gone.into_iter().collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    Ok(v)
}

fn kind_name(s: &str) -> String {
    match s {
        "Widget" => "form fields".into(),
        "Link" => "links".into(),
        "Text" => "notes".into(),
        "FreeText" => "text boxes".into(),
        "Highlight" => "highlights".into(),
        "Ink" => "drawings".into(),
        "StrikeOut" => "strike-throughs".into(),
        "Underline" => "underlines".into(),
        "Square" | "Circle" | "Line" | "Polygon" | "PolyLine" => {
            format!("{} shapes", s.to_lowercase())
        }
        "Stamp" => "stamps".into(),
        "FileAttachment" => "attached files".into(),
        s => s.to_lowercase(),
    }
}

// ---------- page changes ----------

/// Adds `name` to a page's resources of this `kind` (ExtGState, Font…), wherever they're kept.
pub(crate) fn add_resource(
    d: &mut Document,
    page: ObjectId,
    kind: &str,
    name: &str,
    value: Object,
) -> Result<(), Error> {
    let res = d
        .get_dictionary(page)
        .map_err(lo)?
        .get(b"Resources")
        .cloned()
        .unwrap_or_else(|_| Object::Dictionary(Dictionary::new()));
    let (mut dict, at) = match res {
        Object::Reference(r) => (d.get_dictionary(r).map_err(lo)?.clone(), Some(r)),
        Object::Dictionary(x) => (x, None),
        _ => (Dictionary::new(), None),
    };
    match dict.get(kind.as_bytes()).cloned() {
        Ok(Object::Reference(r)) => {
            d.get_dictionary_mut(r).map_err(lo)?.set(name, value);
        }
        Ok(Object::Dictionary(mut sub)) => {
            sub.set(name, value);
            dict.set(kind, sub);
        }
        _ => dict.set(kind, dictionary! { name => value }),
    }
    match at {
        Some(r) => *d.get_dictionary_mut(r).map_err(lo)? = dict,
        None => d
            .get_dictionary_mut(page)
            .map_err(lo)?
            .set("Resources", dict),
    }
    Ok(())
}

/// White on black: a white sheet under the page, and the page turned over by a Difference layer on top.
fn invert(d: &mut Document) -> Result<(), Error> {
    let (_, ids) = crate::pdf::flatten(d)?;
    for id in ids {
        let b = page_box(d, id);
        add_resource(
            d,
            id,
            "ExtGState",
            "UtkInvert",
            dictionary! { "Type" => "ExtGState", "BM" => "Difference" }.into(),
        )?;
        let r = format!("{} {} {} {} re", b[0], b[1], b[2] - b[0], b[3] - b[1]);
        crate::pdf::wrap_content(
            d,
            id,
            &format!("q 1 g {r} f Q q\n"),
            &format!("\nQ q /UtkInvert gs 1 g {r} f Q\n"),
        )?;
    }
    Ok(())
}

/// Where startxref points: is there a table or an xref stream there?
fn xref_ok(b: &[u8]) -> bool {
    let tail = &b[b.len().saturating_sub(2048)..];
    let Some(at) = tail.windows(9).rposition(|w| w == b"startxref") else {
        return false;
    };
    let num: String = tail[at + 9..]
        .iter()
        .map(|c| *c as char)
        .skip_while(|c| c.is_whitespace())
        .take_while(char::is_ascii_digit)
        .collect();
    let Ok(off) = num.parse::<usize>() else {
        return false;
    };
    let Some(here) = b.get(off..) else {
        return false;
    };
    let here = &here[..here.len().min(64)];
    here.starts_with(b"xref") || {
        let s = String::from_utf8_lossy(here);
        let mut w = s.split_whitespace();
        w.next().is_some_and(|x| x.parse::<u32>().is_ok())
            && w.next().is_some_and(|x| x.parse::<u32>().is_ok())
            && w.next().is_some_and(|x| x.starts_with("obj"))
    }
}

fn repair(name: &str, b: &[u8]) -> Result<Out, Error> {
    let mut notes = Vec::new();
    if b.len() > 4 && b.starts_with(b"%PDF") && !xref_ok(b) {
        notes.push("Its index of objects (the cross-reference table) was broken, so it was rebuilt from the file.");
    }
    let tail = &b[b.len().saturating_sub(1024)..];
    if !tail.windows(5).any(|w| w == b"%%EOF") {
        notes.push("The file was cut short: its end marker was missing.");
    }
    let mut d = match load(b, "") {
        Ok(d) => d,
        Err(Error::User(m))
            if m.contains("password") || m.contains("empty") || m.contains("isn't a PDF") =>
        {
            return Err(Error::User(m));
        }
        Err(_) => {
            let fixed = with_pdfium(b, "", |doc| doc.save_to_bytes().map_err(pdfium_err))?;
            notes.push("Read it with the PDF reader's recovery and saved what it found.");
            load(&fixed, "")?
        }
    };
    let n = d.get_pages().len();
    if n == 0 {
        return user("No pages could be recovered from this file.");
    }
    let bytes = save(&mut d, None)?;
    let check = with_pdfium(&bytes, "", |doc| Ok(doc.pages().len() as usize))?;
    let mut t = if notes.is_empty() {
        "Nothing looked broken. This is a cleanly saved copy.".to_string()
    } else {
        notes.join("\n")
    };
    let _ = write!(
        t,
        "\n{} recovered; the copy opens in two PDF readers.",
        plural(check.min(n), "page")
    );
    Ok(Out {
        files: vec![(pdf_name(name, "-repaired"), bytes, PDF)],
        text: Some(t),
    })
}

pub(crate) fn flatten_form(name: &str, b: &[u8]) -> Result<Out, Error> {
    let d = load(b, "")?;
    let mut fields = 0;
    let mut marks = 0;
    for (_, id) in d.get_pages() {
        for (_, a) in annots(&d, id) {
            match subtype(&a).as_str() {
                "Widget" => fields += 1,
                "Link" | "Popup" => {}
                _ => marks += 1,
            }
        }
    }
    if fields + marks == 0 {
        return user("This PDF has no form fields or marks to flatten.");
    }
    let flat = with_pdfium(b, "", |doc| {
        for mut p in doc.pages().iter() {
            p.flatten().map_err(pdfium_err)?;
        }
        doc.save_to_bytes().map_err(pdfium_err)
    })?;
    let mut d = load(&flat, "")?;
    unannotate(&mut d, true, false)?;
    let root = d
        .trailer
        .get(b"Root")
        .and_then(Object::as_reference)
        .map_err(lo)?;
    d.get_dictionary_mut(root).map_err(lo)?.remove(b"AcroForm");
    let mut t = Vec::new();
    if fields > 0 {
        t.push(plural(fields, "form field"));
    }
    if marks > 0 {
        t.push(plural(marks, "mark"));
    }
    Ok(Out {
        files: vec![(pdf_name(name, "-flat"), save(&mut d, None)?, PDF)],
        text: Some(format!(
            "Flattened {} into the pages: they print and show the same everywhere, and can't be changed.",
            t.join(" and ")
        )),
    })
}

// ---------- pictures inside ----------

fn grab(
    o: &PdfPageObject,
    out: &mut Vec<(Vec<u8>, &'static str, &'static str)>,
    seen: &mut HashSet<u64>,
) {
    if let Some(img) = o.as_image_object() {
        let raw = img.get_raw_image_data().unwrap_or_default();
        let (bytes, ext, mime) = if raw.starts_with(&[0xFF, 0xD8, 0xFF]) {
            (raw, "jpg", "image/jpeg")
        } else {
            let Ok(pic) = img.get_raw_image() else { return };
            if pic.width() < 8 || pic.height() < 8 {
                return;
            }
            let mut v = Vec::new();
            if pic
                .write_to(&mut std::io::Cursor::new(&mut v), image::ImageFormat::Png)
                .is_err()
            {
                return;
            }
            (v, "png", "image/png")
        };
        let mut h = std::collections::hash_map::DefaultHasher::new();
        bytes.hash(&mut h);
        if seen.insert(h.finish()) {
            out.push((bytes, ext, mime));
        }
    } else if let Some(f) = o.as_x_object_form_object() {
        for x in f.iter() {
            grab(&x, out, seen);
        }
    }
}

/// Each page's pictures (repeats only where first seen): bytes and extension.
/// A picture's bytes and extension.
pub(crate) type Pic = (Vec<u8>, &'static str);

pub(crate) fn page_images(b: &[u8]) -> Result<Vec<Vec<Pic>>, Error> {
    with_pdfium(b, "", |doc| {
        let mut seen = HashSet::new();
        Ok(doc
            .pages()
            .iter()
            .map(|p| {
                let mut here = Vec::new();
                for o in p.objects().iter() {
                    grab(&o, &mut here, &mut seen);
                }
                here.into_iter().map(|(b, ext, _)| (b, ext)).collect()
            })
            .collect())
    })
}

fn images(name: &str, b: &[u8]) -> Result<Out, Error> {
    type Found<'a> = (usize, usize, (Vec<u8>, &'a str, &'a str));
    let found: Vec<Found> = page_images(b)?
        .into_iter()
        .enumerate()
        .flat_map(|(pi, v)| {
            v.into_iter().enumerate().map(move |(k, (b, ext))| {
                (
                    pi,
                    k,
                    (
                        b,
                        ext,
                        if ext == "jpg" {
                            "image/jpeg"
                        } else {
                            "image/png"
                        },
                    ),
                )
            })
        })
        .collect();
    if found.is_empty() {
        return user("This PDF has no pictures in it.");
    }
    let n = found.len();
    let files: Vec<Part> = found
        .into_iter()
        .map(|(pi, k, (bytes, ext, mime))| {
            (
                format!("{}-p{}-{}.{ext}", stem(name), pi + 1, k + 1),
                bytes,
                mime,
            )
        })
        .collect();
    Ok(Out {
        files,
        text: Some(format!(
            "{} saved as they're stored: photos as JPG, the rest as PNG.",
            plural(n, "picture")
        )),
    })
}

// ---------- the ops ----------

/// Contact sheet: every page small, numbered, on A4 sheets.
fn sheet(name: &str, b: &[u8], cols: u32, labels: bool, as_pdf: bool) -> Result<Out, Error> {
    let mut d = load(b, "")?;
    let cols = cols.clamp(2, 8);
    let rows = ((cols as f32) * 1.3).round() as u32;
    crate::pdf::contact(&mut d, cols, rows, labels)?;
    let bytes = save(&mut d, None)?;
    if as_pdf {
        return Ok(Out {
            files: vec![(pdf_name(name, "-contact-sheet"), bytes, PDF)],
            text: None,
        });
    }
    let files = with_pdfium(&bytes, "", |doc| {
        let n = doc.pages().len() as usize;
        doc.pages()
            .iter()
            .enumerate()
            .map(|(k, p)| {
                let img = draw(&p, 150.0)?;
                let jpg = crate::image::encode_rgba(&img, Format::Jpg, 85, "#ffffff")?;
                Ok((
                    numbered(&format!("{}-sheet.jpg", stem(name)), k, n, "jpg"),
                    jpg,
                    "image/jpeg",
                ))
            })
            .collect::<Result<Vec<Part>, Error>>()
    })?;
    Ok(Out { files, text: None })
}

pub fn each(op: &Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    let report = |t: String| {
        Ok(Out {
            files: vec![],
            text: Some(t),
        })
    };
    match op {
        Op::Render {
            pages,
            format,
            dpi,
            quality,
        } => {
            let fmt = format_of(format)?;
            let dpi = (*dpi).clamp(36, 600) as f32;
            with_pdfium(b, "", |doc| {
                let n = doc.pages().len() as usize;
                let picks = parse_pages(pages, n)?;
                let mut files = Vec::with_capacity(picks.len());
                for i in picks {
                    let img = draw(&page_at(doc, i)?, dpi)?;
                    let bytes = crate::image::encode_rgba(&img, fmt, *quality, "#ffffff")?;
                    files.push((numbered(name, i, n, fmt.ext()), bytes, fmt.mime()));
                }
                Ok(Out { files, text: None })
            })
        }
        Op::Shot {
            page,
            scale,
            trim: t,
        } => with_pdfium(b, "", |doc| {
            let n = doc.pages().len() as usize;
            let i = parse_pages(&page.to_string(), n)?[0];
            let img = draw(&page_at(doc, i)?, 72.0 * scale.clamp(0.5, 6.0))?;
            let img = if *t { trim(img) } else { img };
            let png = crate::image::encode_rgba(&img, Format::Png, 100, "#ffffff")?;
            let (w, h) = img.dimensions();
            Ok(Out {
                files: vec![(
                    format!("{}-page-{}.png", stem(name), i + 1),
                    png,
                    "image/png",
                )],
                text: Some(format!("Page {} as a {w} × {h} picture", i + 1)),
            })
        }),
        Op::Sheet { cols, labels, pdf } => sheet(name, b, *cols, *labels, *pdf),
        Op::Text { marks } => {
            let pages = crate::pdf::texts(b, "")?;
            if pages.iter().all(|p| p.trim().is_empty()) {
                return no_text();
            }
            let body = pages
                .iter()
                .enumerate()
                .map(|(k, p)| {
                    if *marks {
                        format!("--- Page {} ---\n{}", k + 1, p.trim_end())
                    } else {
                        p.trim_end().to_string()
                    }
                })
                .collect::<Vec<_>>()
                .join("\n\n");
            let mut shown: String = body.chars().take(200_000).collect();
            if shown.len() < body.len() {
                shown.push_str("\n… (the rest is in the saved file)");
            }
            Ok(Out {
                files: vec![(
                    format!("{}.txt", stem(name)),
                    format!("{body}\n").into_bytes(),
                    "text/plain",
                )],
                text: Some(shown),
            })
        }
        Op::Words => report(words_report(&crate::pdf::texts(b, "")?)),
        Op::Markdown => {
            let md = markdown(&read_blocks(b)?);
            Ok(Out {
                files: vec![(
                    format!("{}.md", stem(name)),
                    md.clone().into_bytes(),
                    "text/markdown",
                )],
                text: Some(md),
            })
        }
        Op::Html => {
            let h = html(stem(name), &read_blocks(b)?);
            Ok(Out {
                files: vec![(format!("{}.html", stem(name)), h.into_bytes(), "text/html")],
                text: None,
            })
        }
        Op::Images => images(name, b),
        Op::Links { written } => {
            let d = load(b, "")?;
            let texts = if *written {
                Some(crate::pdf::texts(b, "")?)
            } else {
                None
            };
            report(links(&d, texts.as_deref()))
        }
        Op::Search { query, case, whole } => {
            report(find(&crate::pdf::texts(b, "")?, query, *case, *whole)?)
        }
        Op::Highlights => highlights(b, name),
        Op::Unannotate { links, forms } => {
            let mut d = load(b, "")?;
            let gone = unannotate(&mut d, *links, *forms)?;
            if gone.is_empty() {
                return user("This PDF has no comments or marks to remove.");
            }
            let t = gone
                .iter()
                .map(|(k, n)| format!("{} {}", group(*n), kind_name(k)))
                .collect::<Vec<_>>()
                .join("\n");
            Ok(Out {
                files: vec![(pdf_name(name, "-unmarked"), save(&mut d, None)?, PDF)],
                text: Some(format!("Removed:\n{t}")),
            })
        }
        Op::Flatten => flatten_form(name, b),
        Op::Repair => repair(name, b),
        Op::Invert => {
            let mut d = load(b, "")?;
            invert(&mut d)?;
            Ok(Out {
                files: vec![(pdf_name(name, "-dark"), save(&mut d, None)?, PDF)],
                text: None,
            })
        }
        _ => unreachable!("not an export"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(y: f32, size: f32, bold: bool, cells: &[(f32, &str)]) -> Line {
        Line {
            y,
            x0: cells[0].0,
            size,
            bold,
            cells: cells.iter().map(|(x, t)| (*x, t.to_string())).collect(),
        }
    }

    #[test]
    fn blocks_read_headings_lists_tables_and_paragraphs() {
        let page = vec![
            line(800.0, 24.0, true, &[(50.0, "Annual report")]),
            line(760.0, 11.0, false, &[(50.0, "Sales grew in every re-")]),
            line(746.0, 11.0, false, &[(50.0, "gion this year.")]),
            line(720.0, 11.0, false, &[(50.0, "• Fewer returns")]),
            line(706.0, 11.0, false, &[(50.0, "2. Faster delivery")]),
            line(680.0, 11.0, false, &[(50.0, "Region"), (200.0, "Sales")]),
            line(666.0, 11.0, false, &[(50.0, "North"), (200.0, "1,200")]),
            line(652.0, 11.0, false, &[(50.0, "South"), (205.0, "980")]),
        ];
        let b = blocks(&[
            page,
            vec![line(800.0, 11.0, false, &[(50.0, "Next page.")])],
        ]);
        assert_eq!(
            b,
            vec![
                Block::Heading(1, "Annual report".into()),
                Block::Para("Sales grew in every region this year.".into()),
                Block::Item(false, "Fewer returns".into()),
                Block::Item(true, "Faster delivery".into()),
                Block::Table(vec![
                    vec!["Region".into(), "Sales".into()],
                    vec!["North".into(), "1,200".into()],
                    vec!["South".into(), "980".into()],
                ]),
                Block::Page(2),
                Block::Para("Next page.".into()),
            ]
        );
        let md = markdown(&b);
        assert!(md.contains("# Annual report\n"), "{md}");
        assert!(md.contains("- Fewer returns\n1. Faster delivery\n"), "{md}");
        assert!(
            md.contains("| Region | Sales |\n|---|---|\n| North | 1,200 |"),
            "{md}"
        );
        let h = html("r", &b);
        assert!(
            h.contains("<h1>Annual report</h1>")
                && h.contains("<ul>\n<li>Fewer returns</li>\n</ul>\n<ol>"),
            "{h}"
        );
        assert!(h.contains("<section id=\"page-2\">"), "{h}");
    }

    #[test]
    fn words_and_search_count_like_people() {
        assert_eq!(word_count("Hello, world — it's 2026!"), 4);
        assert_eq!(word_count("日本語 text"), 4);
        let pages = vec![
            "The cat sat.\nA cat-flap".to_string(),
            "No CAT here, category.".to_string(),
        ];
        let t = find(&pages, "cat", false, true).unwrap();
        assert!(t.starts_with("3 matches on 2 pages"), "{t}");
        assert!(
            find(&pages, "cat", true, false)
                .unwrap()
                .starts_with("3 matches"),
            "case-sensitive keeps category"
        );
        assert_eq!(find(&pages, "dog", false, false).unwrap(), "No matches.");
        assert!(
            words_report(&pages).starts_with("Words: 9\n"),
            "{}",
            words_report(&pages)
        );
        assert_eq!(group(1234567), "1,234,567");
        assert_eq!(
            urls_in("see (https://a.example/x). or www.b.example, not www."),
            vec!["https://a.example/x", "www.b.example"]
        );
    }

    #[test]
    fn xref_check_finds_a_broken_table() {
        let good = crate::pdf::tests::sample(1);
        assert!(xref_ok(&good));
        let mut bad = good.clone();
        let at = bad.windows(9).rposition(|w| w == b"startxref").unwrap();
        bad.truncate(at);
        bad.extend_from_slice(b"startxref\n999999\n%%EOF\n");
        assert!(!xref_ok(&bad));
    }
}
