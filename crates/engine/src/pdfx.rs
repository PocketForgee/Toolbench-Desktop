//! PDF exports: pages as pictures, text with its headings, lists and tables, the pictures inside,
//! links and highlights; and the fixes that need a reader (flatten, repair, dark pages).

use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;
use std::hash::{Hash, Hasher};

use image::RgbaImage;
use lopdf::{Dictionary, Document, Object, ObjectId, dictionary};
use pdfium_render::prelude::{
    PdfDocument, PdfFontWeight, PdfPage, PdfPageObject, PdfPageObjectCommon, PdfPageObjectsCommon,
    PdfPathFillMode, PdfRect, PdfRenderConfig,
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
    pub x1: f32,
    pub size: f32,
    pub bold: bool,
    pub cells: Vec<(f32, String)>,
    /// Where each cell's text ends.
    pub ends: Vec<f32>,
    /// The ruled table (drawn grid) this row belongs to, from 1; 0 when none.
    pub grid: usize,
    /// A drawn table's header shading, on its first row ("D9E2F3").
    pub shade: Option<String>,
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
    // A column gap is wide for the type size and wide next to this line's word gaps:
    // justified text spreads its words, but evenly.
    let mut gaps: Vec<f32> = g
        .windows(2)
        .map(|w| w[1].x0 - w[0].x1)
        .filter(|d| *d > 0.2 * size)
        .collect();
    // Only a line with many word gaps says how wide its words are spread (the lower
    // quartile: a few column gaps must not count as word gaps).
    let wide = if gaps.len() >= 8 {
        gaps.sort_by(f32::total_cmp);
        (gaps[gaps.len() / 4] * 2.5).max(1.2 * size)
    } else {
        1.2 * size
    };
    let mut cells: Vec<Cell> = Vec::new();
    let mut prev: Option<&Glyph> = None;
    // Bold runs inside a cell are marked with BOLD on and off.
    let mut on = false;
    for x in g.iter() {
        let gap = prev.map(|p| x.x0 - p.x1).unwrap_or(0.0);
        if prev.is_none() || gap > wide {
            if on {
                cells.last_mut().unwrap().2.push(BOLD);
                on = false;
            }
            cells.push((x.x0, x.x1, String::new()));
        } else if x.space || gap > 0.2 * size {
            cells.last_mut().unwrap().2.push(' ');
        }
        let cell = cells.last_mut().unwrap();
        if x.bold != on {
            // A bold run ends before the space that follows it ("**Parties.** This").
            if on && cell.2.ends_with(' ') {
                cell.2.pop();
                cell.2.push(BOLD);
                cell.2.push(' ');
            } else {
                cell.2.push(BOLD);
            }
            on = x.bold;
        }
        cell.2.push(x.c);
        cell.1 = cell.1.max(x.x1);
        prev = Some(x);
    }
    if on {
        cells.last_mut().unwrap().2.push(BOLD);
    }
    let bold = g.iter().filter(|x| !x.c.is_whitespace()).all(|x| x.bold);
    let x1 = g.iter().map(|x| x.x1).fold(g[0].x1, f32::max);
    out.push(Line::new(g[0].y, x1, size, bold, tidy(cells)));
    g.clear();
}

/// Marks the start and end of a bold run inside a line's text (a private-use character).
pub(crate) const BOLD: char = '\u{E001}';

/// Text without its bold marks.
pub(crate) fn plain(s: &str) -> String {
    s.replace(BOLD, "")
}

/// Bold runs as (text, bold) pieces, in order.
pub(crate) fn runs(s: &str) -> Vec<(&str, bool)> {
    s.split(BOLD)
        .enumerate()
        .filter(|(_, t)| !t.is_empty())
        .map(|(k, t)| (t, k % 2 == 1))
        .collect()
}

/// A cell while a line is built: where it starts and ends, and its text.
type Cell = (f32, f32, String);

impl Line {
    fn new(y: f32, x1: f32, size: f32, bold: bool, cells: Vec<Cell>) -> Line {
        Line {
            y,
            x0: cells.first().map(|c| c.0).unwrap_or(0.0),
            x1,
            size,
            bold,
            ends: cells.iter().map(|c| c.1).collect(),
            cells: cells.into_iter().map(|c| (c.0, c.2)).collect(),
            grid: 0,
            shade: None,
        }
    }
    fn parts(&self) -> Vec<Cell> {
        self.cells
            .iter()
            .zip(&self.ends)
            .map(|((x, t), e)| (*x, *e, t.clone()))
            .collect()
    }
}

/// Trimmed cells, with punctuation set apart by spacing (" ;", " :") kept on its words.
fn tidy(cells: Vec<Cell>) -> Vec<Cell> {
    let mut out: Vec<Cell> = Vec::new();
    for (x, end, t) in cells {
        // Bold marks wrapping nothing are dropped.
        let t = t.replace(&format!("{BOLD}{BOLD}"), "");
        let t = t.trim().to_string();
        if plain(&t).trim().is_empty() {
            continue;
        }
        if let Some(last) = out.last_mut()
            && plain(&t).chars().all(|c| ";:,.)]}%".contains(c))
        {
            last.2.push_str(&t);
            last.1 = last.1.max(end);
            continue;
        }
        out.push((x, end, t));
    }
    out
}

/// Many PDFs write a table column by column, so each cell reads as its own short line.
/// Short lines on one baseline, side by side, are put back together as one row.
fn merge_rows(lines: Vec<Line>) -> Vec<Line> {
    if lines.len() < 2 {
        return lines;
    }
    let left = lines.iter().map(|l| l.x0).fold(f32::MAX, f32::min);
    let right = lines.iter().map(|l| l.x1).fold(f32::MIN, f32::max);
    // Wider than this is a line of prose (a page column), never a table cell.
    let narrow = (right - left) * 0.42;
    let short = |l: &Line| l.x1 - l.x0 < narrow;
    let mut used = vec![false; lines.len()];
    let mut out = Vec::with_capacity(lines.len());
    for i in 0..lines.len() {
        if used[i] {
            continue;
        }
        used[i] = true;
        let mut row = vec![i];
        if short(&lines[i]) {
            for j in i + 1..lines.len() {
                let b = &lines[j];
                if used[j]
                    || !short(b)
                    || (lines[i].y - b.y).abs() > 0.35 * lines[i].size.max(b.size)
                    || row
                        .iter()
                        .any(|&k| lines[k].x0 < b.x1 && b.x0 < lines[k].x1)
                {
                    continue;
                }
                used[j] = true;
                row.push(j);
            }
        }
        if row.len() == 1 {
            out.push(lines[i].clone());
            continue;
        }
        row.sort_by(|a, b| lines[*a].x0.total_cmp(&lines[*b].x0));
        let mut cells: Vec<Cell> = Vec::new();
        let mut end = f32::MIN;
        for &k in &row {
            let l = &lines[k];
            for (n, c) in l.parts().into_iter().enumerate() {
                // Runs that nearly touch are one cell split by the PDF, not two columns.
                match cells.last_mut() {
                    Some(last) if n == 0 && c.0 - end < 1.2 * l.size => {
                        last.2.push(' ');
                        last.2.push_str(&c.2);
                        last.1 = c.1;
                    }
                    _ => cells.push(c),
                }
            }
            end = end.max(l.x1);
        }
        let bold = row.iter().all(|k| lines[*k].bold);
        out.push(Line::new(lines[i].y, end, lines[i].size, bold, tidy(cells)));
    }
    out
}

/// A page's lines in reading order, as PDFium gives the characters.
pub(crate) fn lines(page: &PdfPage) -> Result<Vec<Line>, Error> {
    Ok(layout(page, &mut Faces::default())?.0)
}

/// How the text is set: characters per font, and per (size in tenths of a point, colour).
#[derive(Default)]
pub(crate) struct Faces {
    fonts: HashMap<String, usize>,
    colors: HashMap<(u32, String), usize>,
}

/// A page's lines, with its drawn tables and fill-in lines read in, and the height of
/// each separator rule (a long drawn line that isn't part of a table or a field).
/// `faces` counts how the characters are set.
pub(crate) fn layout(page: &PdfPage, faces: &mut Faces) -> Result<(Vec<Line>, Vec<f32>), Error> {
    let lines = text_lines(page, faces)?;
    let mut boxes = Vec::new();
    for o in page.objects().iter() {
        strokes(&o, &mut boxes);
    }
    Ok(read_drawing(lines, &boxes))
}

/// A drawn shape: its bounds (left, bottom, right, top), and its fill when it is filled
/// with a colour that isn't white.
type Shape = ([f32; 4], Option<String>);

/// The page's drawn shapes, forms included.
fn strokes(o: &PdfPageObject, out: &mut Vec<Shape>) {
    if let Some(path) = o.as_path_object() {
        if let Ok(q) = o.bounds() {
            let fill = path
                .fill_mode()
                .ok()
                .filter(|m| *m != PdfPathFillMode::None)
                .and_then(|_| o.fill_color().ok())
                .filter(|c| {
                    c.alpha() > 0
                        && u16::from(c.red()) + u16::from(c.green()) + u16::from(c.blue()) < 735
                })
                .map(|c| format!("{:02X}{:02X}{:02X}", c.red(), c.green(), c.blue()));
            out.push((
                [
                    q.left().value,
                    q.bottom().value,
                    q.right().value,
                    q.top().value,
                ],
                fill,
            ));
        }
    } else if let Some(f) = o.as_x_object_form_object() {
        for x in f.iter() {
            strokes(&x, out);
        }
    }
}

/// A straight drawn line: from `a` to `b` along it, at `at` across it.
#[derive(Debug, Clone, Copy)]
struct Seg {
    a: f32,
    b: f32,
    at: f32,
    /// Drawn as a line (not the side of a box): only these can be fields or separators.
    thin: bool,
}

/// Values within `tol` of each other, as one (sorted).
fn distinct(mut v: Vec<f32>, tol: f32) -> Vec<f32> {
    v.sort_by(f32::total_cmp);
    let mut out: Vec<f32> = Vec::new();
    for x in v {
        if out.last().is_none_or(|l| x - l > tol) {
            out.push(x);
        }
    }
    out
}

/// Lines drawn on the page become what they mean: a grid of rules is a table (its rows
/// and empty cells kept), a rule beside a label is a field to fill in (an empty cell),
/// and a long rule on its own is a separator.
fn read_drawing(mut lines: Vec<Line>, boxes: &[Shape]) -> (Vec<Line>, Vec<f32>) {
    // Thin shapes are lines; a box gives its four sides.
    let (mut hs, mut vs) = (Vec::new(), Vec::new());
    for &([l, b, r, t], _) in boxes {
        let (w, h) = (r - l, t - b);
        let seg = |a, b, at, thin| Seg { a, b, at, thin };
        if h <= 2.5 && w >= 4.0 {
            hs.push(seg(l, r, (t + b) / 2.0, true));
        } else if w <= 2.5 && h >= 4.0 {
            vs.push(seg(b, t, (l + r) / 2.0, true));
        } else if w > 2.5 && h > 2.5 {
            hs.push(seg(l, r, t, false));
            hs.push(seg(l, r, b, false));
            vs.push(seg(b, t, l, false));
            vs.push(seg(b, t, r, false));
        }
    }
    let mut used_h = vec![false; hs.len()];
    // Grids: upright rules whose heights overlap, crossed by rules across.
    vs.sort_by(|p, q| q.b.total_cmp(&p.b));
    let mut groups: Vec<(f32, f32, Vec<f32>)> = Vec::new();
    for v in &vs {
        match groups
            .iter_mut()
            .find(|g| v.a < g.1 - 1.0 && v.b > g.0 + 1.0)
        {
            Some(g) => {
                g.0 = g.0.min(v.a);
                g.1 = g.1.max(v.b);
                g.2.push(v.at);
            }
            None => groups.push((v.a, v.b, vec![v.at])),
        }
    }
    let mut grid = 0;
    for (bot, top, xs) in groups {
        let xs = distinct(xs, 2.5);
        if xs.len() < 3 {
            continue;
        }
        let (left, right) = (xs[0], xs[xs.len() - 1]);
        let mut ys: Vec<f32> = vec![bot, top];
        let mut mine = Vec::new();
        for (k, h) in hs.iter().enumerate() {
            let cover = h.b.min(right) - h.a.max(left);
            if h.at >= bot - 2.5 && h.at <= top + 2.5 && cover >= 0.4 * (right - left) {
                ys.push(h.at);
                mine.push(k);
            }
        }
        let mut ys = distinct(ys, 2.5);
        ys.reverse();
        if ys.len() < 3 {
            continue;
        }
        let (rows, cols) = (ys.len() - 1, xs.len() - 1);
        let inside = |l: &Line| {
            l.grid == 0 && l.y < top && l.y > bot && l.x0 >= left - 2.0 && l.x1 <= right + 2.0
        };
        let mut cells = vec![vec![String::new(); cols]; rows];
        let mut sizes = Vec::new();
        for l in lines.iter().filter(|l| inside(l)) {
            let r = (0..rows).find(|&r| l.y > ys[r + 1]).unwrap_or(rows - 1);
            for (x, t) in &l.cells {
                let c = (0..cols).rev().find(|&c| xs[c] <= x + 1.0).unwrap_or(0);
                join(&mut cells[r][c], t);
            }
            sizes.push(l.size);
        }
        // A frame or a drawing with little text in it is not a table.
        if cells.iter().flatten().filter(|c| !c.is_empty()).count() < 2 {
            continue;
        }
        for k in mine {
            used_h[k] = true;
        }
        // Everything drawn inside the table (cell shading, its own rules) is the table's.
        for (k, h) in hs.iter().enumerate() {
            if h.at >= bot - 2.5 && h.at <= top + 2.5 && h.a >= left - 2.5 && h.b <= right + 2.5 {
                used_h[k] = true;
            }
        }
        let at = lines.iter().position(&inside).unwrap_or(lines.len());
        lines.retain(|l| !inside(l));
        grid += 1;
        sizes.sort_by(f32::total_cmp);
        let size = sizes.get(sizes.len() / 2).copied().unwrap_or(10.0);
        // The header's shading: a filled box in the first row.
        let shade = boxes
            .iter()
            .find(|([l, b, r, t], fill)| {
                fill.is_some()
                    && *l >= left - 2.5
                    && *r <= right + 2.5
                    && *t <= ys[0] + 2.5
                    && *b >= ys[1] - 2.5
            })
            .and_then(|x| x.1.clone());
        let rows_out: Vec<Line> = cells
            .into_iter()
            .enumerate()
            .map(|(r, row)| Line {
                y: (ys[r] + ys[r + 1]) / 2.0,
                x0: left,
                x1: right,
                size,
                bold: false,
                cells: row
                    .into_iter()
                    .enumerate()
                    .map(|(c, t)| (xs[c], t))
                    .collect(),
                ends: xs[1..].to_vec(),
                grid,
                shade: if r == 0 { shade.clone() } else { None },
            })
            .collect();
        lines.splice(at..at, rows_out);
    }
    // Fields: a rule just under a line's baseline, where no text is.
    for l in lines.iter_mut().filter(|l| l.grid == 0) {
        let mut add = Vec::new();
        for (k, h) in hs.iter().enumerate() {
            if used_h[k]
                || !h.thin
                || h.at < l.y - 0.9 * l.size
                || h.at > l.y + 0.3 * l.size
                || h.b - h.a < 2.5 * l.size
                || l.cells
                    .iter()
                    .zip(&l.ends)
                    .any(|((x, _), e)| h.a < e - 1.0 && h.b > x + 1.0)
            {
                continue;
            }
            used_h[k] = true;
            add.push((h.a, h.b));
        }
        if add.is_empty() {
            continue;
        }
        let mut parts = l.parts();
        parts.extend(add.into_iter().map(|(a, b)| (a, b, String::new())));
        parts.sort_by(|p, q| p.0.total_cmp(&q.0));
        l.x1 = l.x1.max(parts.iter().map(|p| p.1).fold(f32::MIN, f32::max));
        l.ends = parts.iter().map(|p| p.1).collect();
        l.cells = parts.into_iter().map(|p| (p.0, p.2)).collect();
    }
    // Separators: long rules left over.
    let (left, right) = lines
        .iter()
        .fold((f32::MAX, f32::MIN), |a, l| (a.0.min(l.x0), a.1.max(l.x1)));
    let rules = hs
        .iter()
        .zip(&used_h)
        .filter(|(h, used)| !**used && h.thin && h.b - h.a >= 0.6 * (right - left))
        .map(|(h, _)| h.at)
        .collect();
    (lines, distinct(rules, 2.0))
}

fn text_lines(page: &PdfPage, faces: &mut Faces) -> Result<Vec<Line>, Error> {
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
        *faces.fonts.entry(ch.font_name()).or_default() += 1;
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
        if let Ok(c) = ch.fill_color() {
            let hex = format!("{:02X}{:02X}{:02X}", c.red(), c.green(), c.blue());
            *faces.colors.entry(((size * 10.0) as u32, hex)).or_default() += 1;
        }
        space = false;
    }
    to_line(&mut cur, &mut out);
    out.retain(|l| !l.cells.is_empty());
    Ok(merge_rows(out))
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Block {
    Heading(u8, String),
    Para(String),
    /// A list entry: its number when the list is numbered (kept as printed), or a bullet.
    Item(Option<u32>, String),
    Table(Vec<Vec<String>>, Look),
    /// The start of page k (from 1), after the first.
    Page(usize),
    /// Picture k of page p (from 0), where it sits among the text.
    Pic(usize, usize),
    /// A drawn separator line across the text.
    Rule,
}

/// How a table was drawn, for a document that should look like the PDF.
#[derive(Debug, Clone, PartialEq, Default)]
pub(crate) struct Look {
    /// Column widths in points, as on the page; empty when not known.
    pub widths: Vec<f32>,
    /// Rules drawn around every cell.
    pub ruled: bool,
    /// A form: no rules, and each empty cell is a line to write on.
    pub fields: bool,
    /// The header row's shading ("D9E2F3").
    pub shade: Option<String>,
}

/// Bullets, including the Symbol and Wingdings ones Word puts in PDFs (private-use characters).
const BULLETS: &str = "•●▪◦‣-*–·■□➢►▶◆◇○✓✔➤→\u{f0b7}\u{f0a7}\u{f076}\u{f0d8}\u{f0fc}\u{f0e0}";

fn list_start(t: &str) -> Option<(Option<u32>, String)> {
    // A bold marker ("**1.** Parties"): the marks around the marker are set aside, and a
    // bold run that goes on into the text is reopened there.
    let t = t.trim_start();
    let head = t.find(' ').unwrap_or(t.len());
    if t[..head].contains(BOLD) {
        let open = t[..head].matches(BOLD).count() % 2 == 1;
        let bare = format!("{}{}", t[..head].replace(BOLD, ""), &t[head..]);
        return list_start(&bare)
            .map(|(n, rest)| (n, if open { format!("{BOLD}{rest}") } else { rest }));
    }
    let mut cs = t.chars();
    let first = cs.next()?;
    if BULLETS.contains(first) {
        let rest = cs.as_str();
        if rest.starts_with(' ') || first != '-' && first != '*' {
            let rest = rest.trim();
            return (!rest.is_empty()).then(|| (None, rest.to_string()));
        }
    }
    let digits = t.chars().take_while(|c| c.is_ascii_digit()).count();
    if (1..=3).contains(&digits) {
        let rest = &t[digits..];
        if let Some(r) = rest.strip_prefix(['.', ')'])
            && r.starts_with(' ')
        {
            return Some((t[..digits].parse().ok(), r.trim().to_string()));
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

/// The column a run starting at x falls under.
fn column(anchors: &[f32], x: f32) -> usize {
    anchors
        .iter()
        .enumerate()
        .min_by(|a, b| (a.1 - x).abs().total_cmp(&(b.1 - x).abs()))
        .map(|a| a.0)
        .unwrap_or(0)
}

/// Lines of rows lined up under the widest row's columns. A line that only continues
/// cells (a cell's text wrapped: nothing in the first column, set close under the row
/// above) is joined into that row instead of starting a new one.
fn table(rows: &[&Line]) -> (Vec<Vec<String>>, Look) {
    let widest = rows.iter().max_by_key(|l| l.cells.len()).unwrap();
    let anchors: Vec<f32> = widest.cells.iter().map(|c| c.0).collect();
    let right = rows
        .iter()
        .flat_map(|l| l.ends.iter().copied())
        .fold(f32::MIN, f32::max);
    let mut widths: Vec<f32> = anchors.windows(2).map(|w| w[1] - w[0]).collect();
    widths.push((right - anchors[anchors.len() - 1]).max(10.0));
    // Empty cells only come from drawn lines to write on.
    let fields = rows.iter().any(|l| l.cells.iter().any(|c| c.1.is_empty()));
    let look = Look {
        widths,
        ruled: !fields,
        fields,
        shade: None,
    };
    let mut out: Vec<Vec<String>> = Vec::new();
    for (i, l) in rows.iter().enumerate() {
        let cols: Vec<usize> = l.cells.iter().map(|c| column(&anchors, c.0)).collect();
        let wrapped = i > 0
            && !cols.contains(&0)
            && (l.cells.len() == 1
                || (rows[i - 1].y - l.y).abs() <= 1.35 * l.size.max(rows[i - 1].size));
        if !wrapped || out.is_empty() {
            out.push(vec![String::new(); anchors.len()]);
        }
        let row = out.last_mut().unwrap();
        for ((_, t), k) in l.cells.iter().zip(cols) {
            join(&mut row[k], t);
        }
    }
    (out, look)
}

/// A list marker standing alone in its own column ("1", "2.", "•"): its number, or a bullet.
fn marker(t: &str) -> Option<Option<u32>> {
    let t = plain(t);
    let t = t.trim();
    let mut cs = t.chars();
    let first = cs.next()?;
    if cs.next().is_none() && BULLETS.contains(first) {
        return Some(None);
    }
    let digits = t.chars().take_while(|c| c.is_ascii_digit()).count();
    let rest = &t[digits..];
    ((1..=3).contains(&digits) && matches!(rest, "" | "." | ")")).then(|| t[..digits].parse().ok())
}

/// Headings, paragraphs, list items and tables, read from the lines' sizes, weights and gaps.
/// `inserts` holds things drawn on each page (pictures, separator rules) by their top edge,
/// so they land between the right blocks.
pub(crate) fn blocks(pages: &[Vec<Line>], inserts: &[Vec<(f32, Block)>]) -> Vec<Block> {
    let body = body_size(pages);
    let big = heading_sizes(pages, body);
    blocks_sized(pages, inserts, body, &big)
}

/// The sizes headings are set in, largest first: level 1, 2, 3.
fn heading_sizes(pages: &[Vec<Line>], body: f32) -> Vec<f32> {
    let mut big = distinct(
        pages
            .iter()
            .flatten()
            .filter(|l| l.grid == 0 && l.size >= body * 1.1)
            .map(|l| l.size)
            .collect(),
        0.5,
    );
    big.reverse();
    big
}

/// The body size: the size most of the text is set in.
fn body_size(pages: &[Vec<Line>]) -> f32 {
    let mut sized: Vec<(f32, usize)> = pages
        .iter()
        .flatten()
        .map(|l| (l.size, l.text().chars().count()))
        .collect();
    sized.sort_by(|a, b| a.0.total_cmp(&b.0));
    let total: usize = sized.iter().map(|s| s.1).sum();
    let mut run = 0;
    sized
        .iter()
        .find(|s| {
            run += s.1;
            run * 2 >= total
        })
        .map(|s| s.0)
        .unwrap_or(10.0)
}

fn blocks_sized(
    pages: &[Vec<Line>],
    inserts: &[Vec<(f32, Block)>],
    body: f32,
    big: &[f32],
) -> Vec<Block> {
    // Heading levels by rank: the largest heading size is level 1, the next level 2.
    let level = |l: &Line| -> Option<u8> {
        if l.grid > 0 {
            return None;
        }
        let t = plain(&l.text());
        if l.size >= body * 1.1 {
            let k = big
                .iter()
                .position(|s| (s - l.size).abs() <= 0.5)
                .unwrap_or(0);
            Some((k + 1).min(3) as u8)
        } else if l.bold && t.chars().count() <= 90 && !t.ends_with(['.', ',', ';', ':']) {
            Some((big.len() + 1).min(3) as u8)
        } else {
            None
        }
    };
    // A list entry: a marker at the start ("1. Text"), or a marker alone in a column
    // with the entry's text in the next.
    let entry = |l: &Line| -> Option<(Option<u32>, String)> {
        if l.grid > 0 {
            return None;
        }
        if l.cells.len() == 2
            && let Some(n) = marker(&l.cells[0].1)
        {
            return Some((n, l.cells[1].1.clone()));
        }
        list_start(&l.text())
    };
    let mut out = Vec::new();
    for (pi, page) in pages.iter().enumerate() {
        if pi > 0 {
            out.push(Block::Page(pi + 1));
        }
        // Drawn things still to place, highest first.
        let mut waiting: Vec<(f32, Block)> = inserts.get(pi).cloned().unwrap_or_default();
        waiting.sort_by(|a, b| b.0.total_cmp(&a.0));
        let mut i = 0;
        while i < page.len() {
            let l = &page[i];
            // Anything drawn above this line comes before it.
            while waiting.first().is_some_and(|p| p.0 > l.y + l.size) {
                out.push(waiting.remove(0).1);
            }
            // A drawn table: its rows as the grid has them, empty cells included.
            if l.grid > 0 {
                let mut j = i;
                while j < page.len() && page[j].grid == l.grid {
                    j += 1;
                }
                let look = Look {
                    widths: l.cells.iter().zip(&l.ends).map(|(c, e)| e - c.0).collect(),
                    ruled: true,
                    fields: false,
                    shade: l.shade.clone(),
                };
                out.push(Block::Table(
                    page[i..j]
                        .iter()
                        .map(|r| r.cells.iter().map(|c| c.1.clone()).collect())
                        .collect(),
                    look,
                ));
                i = j;
                continue;
            }
            let close = |a: &Line, b: &Line| (a.y - b.y).abs() <= 1.9 * a.size.max(b.size);
            let item = entry(l);
            // A table: two or more lines in a row with columns, and the lines where a
            // cell's text wrapped (one run, under a column other than the first).
            if l.cells.len() >= 2 && item.is_none() {
                let mut anchors: Vec<f32> = l.cells.iter().map(|c| c.0).collect();
                let mut multi = 1;
                let mut j = i + 1;
                // Rows are padded, so they sit further apart than lines of text.
                let near = |a: &Line, b: &Line| (a.y - b.y).abs() <= 3.0 * a.size.max(b.size);
                while j < page.len() && page[j].grid == 0 && near(&page[j - 1], &page[j]) {
                    let n = &page[j];
                    if n.cells.len() >= 2 && entry(n).is_none() {
                        if n.cells.len() > anchors.len() {
                            anchors = n.cells.iter().map(|c| c.0).collect();
                        }
                        multi += 1;
                    } else if !(n.cells.len() == 1
                        && level(n).is_none()
                        && column(&anchors, n.x0) > 0
                        && anchors.iter().any(|a| (a - n.x0).abs() <= n.size))
                    {
                        break;
                    }
                    j += 1;
                }
                if multi >= 2 {
                    // Top to bottom: rows rebuilt from a column-by-column PDF can be out of order.
                    let mut rows: Vec<&Line> = page[i..j].iter().collect();
                    rows.sort_by(|a, b| b.y.total_cmp(&a.y));
                    let (rows, look) = table(&rows);
                    out.push(Block::Table(rows, look));
                    i = j;
                    continue;
                }
            }
            let text = l.text();
            if item.is_none()
                && let Some(h) = level(l)
            {
                let mut t = plain(&text);
                let mut j = i + 1;
                while j < page.len()
                    && level(&page[j]) == Some(h)
                    && (page[j].size - l.size).abs() < 0.5
                    && close(&page[j - 1], &page[j])
                    && h < 3
                {
                    join(&mut t, &plain(&page[j].text()));
                    j += 1;
                }
                out.push(Block::Heading(h, t));
                i = j;
                continue;
            }
            if let Some((number, mut t)) = item {
                // The entry's text starts where its words do, after the marker.
                let indent = if l.cells.len() == 2 {
                    l.cells[1].0
                } else {
                    l.x0 + l.size * 0.5
                };
                let mut j = i + 1;
                while j < page.len()
                    && page[j].grid == 0
                    && entry(&page[j]).is_none()
                    && level(&page[j]).is_none()
                    && page[j].x0 >= indent - l.size * 0.5
                    && page[j].x0 > l.x0 + l.size * 0.5
                    && close(&page[j - 1], &page[j])
                {
                    join(&mut t, &page[j].text());
                    j += 1;
                }
                out.push(Block::Item(number, t));
                i = j;
                continue;
            }
            let mut t = text;
            let mut j = i + 1;
            while j < page.len() {
                let n = &page[j];
                if n.grid > 0
                    || level(n).is_some()
                    || n.cells.len() >= 2
                    || entry(n).is_some()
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
        out.extend(waiting.into_iter().map(|p| p.1));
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
    Ok(blocks(&pages, &[]))
}

/// What a separator rule at height y inserts.
fn rules(ys: &[f32]) -> Vec<(f32, Block)> {
    ys.iter().map(|y| (*y, Block::Rule)).collect()
}

/// The page the text sits on, for a document that should look like the PDF: page size,
/// margins, the main font and the sizes of body text and headings, in points.
pub(crate) struct Sheet {
    pub w: f32,
    pub h: f32,
    pub left: f32,
    pub right: f32,
    pub top: f32,
    pub bottom: f32,
    pub font: String,
    pub size: f32,
    pub heads: [f32; 3],
    /// The headings' colour ("1F3864") when it isn't black.
    pub head_color: Option<String>,
}

/// A font's family as Word knows it: "ABCDEF+ArialMT" and "Arial-BoldMT" are Arial.
fn family(name: &str) -> String {
    let name = name.split_once('+').map(|x| x.1).unwrap_or(name);
    let base = name.split([',', '-']).next().unwrap_or(name);
    let base = base
        .trim_end_matches("PSMT")
        .trim_end_matches("MT")
        .trim_end_matches("PS");
    match base.to_ascii_lowercase().as_str() {
        "helvetica" | "arial" | "arialnarrow" => "Arial".into(),
        "times" | "timesnewroman" | "timesroman" => "Times New Roman".into(),
        "courier" | "couriernew" => "Courier New".into(),
        "" => "Calibri".into(),
        _ => base.to_string(),
    }
}

/// A PDF read for a document: its blocks, each page's pictures, and its page.
pub(crate) type ReadDoc = (Vec<Block>, Vec<Vec<Placed>>, Sheet);

/// The text's blocks with each page's pictures (when asked for) and separator rules in
/// place among them, the pictures, and the page the text sits on.
pub(crate) fn read_document(b: &[u8], pictures: bool) -> Result<ReadDoc, Error> {
    let mut faces = Faces::default();
    let (pages, pics, drawn, (w, h)) = with_pdfium(b, "", |doc| {
        let mut seen = HashSet::new();
        let (mut pages, mut pics, mut drawn) = (Vec::new(), Vec::new(), Vec::new());
        let mut size = (595.0, 842.0);
        for (k, p) in doc.pages().iter().enumerate() {
            if k == 0 {
                size = (p.width().value, p.height().value);
            }
            let (l, r) = layout(&p, &mut faces)?;
            pages.push(l);
            drawn.push(r);
            let mut here = Vec::new();
            if pictures {
                for o in p.objects().iter() {
                    grab(doc, &o, None, &mut here, &mut seen);
                }
            }
            pics.push(here);
        }
        Ok((pages, pics, drawn, size))
    })?;
    if pages.iter().all(Vec::is_empty) {
        return no_text();
    }
    let inserts: Vec<Vec<(f32, Block)>> = pics
        .iter()
        .zip(&drawn)
        .enumerate()
        .map(|(pi, (p, r))| {
            let mut v = rules(r);
            v.extend(
                p.iter()
                    .enumerate()
                    .map(|(k, x)| (x.top, Block::Pic(pi, k))),
            );
            v
        })
        .collect();
    let body = body_size(&pages);
    let big = heading_sizes(&pages, body);
    let all = || pages.iter().flatten();
    // Margins from where the text sits, within what Word allows for a page.
    let margin = |v: f32| v.clamp(18.0, 108.0);
    let sheet = Sheet {
        w,
        h,
        left: margin(all().map(|l| l.x0).fold(w, f32::min)),
        right: margin(w - all().map(|l| l.x1).fold(0.0, f32::max)),
        top: margin(
            h - all()
                .map(|l| l.y + l.size)
                .chain(pics.iter().flatten().map(|p| p.top).filter(|t| *t < h))
                .fold(0.0, f32::max),
        ),
        bottom: margin(all().map(|l| l.y - l.size * 0.3).fold(h, f32::min)),
        font: family(
            faces
                .fonts
                .iter()
                .max_by_key(|f| f.1)
                .map(|f| f.0.as_str())
                .unwrap_or(""),
        ),
        size: body,
        heads: [
            big.first().copied().unwrap_or(body * 1.6),
            big.get(1).copied().unwrap_or(body * 1.3),
            big.get(2).copied().unwrap_or(body * 1.1),
        ],
        head_color: big.last().and_then(|least| {
            faces
                .colors
                .iter()
                .filter(|((t, _), _)| *t as f32 / 10.0 >= least - 0.3)
                .max_by_key(|x| x.1)
                .map(|((_, c), _)| c.clone())
                .filter(|c| c != "000000")
        }),
    };
    Ok((blocks_sized(&pages, &inserts, body, &big), pics, sheet))
}

fn no_text<T>() -> Result<T, Error> {
    user("This PDF has no text to read: its pages are pictures, like a scan.")
}

fn md_cell(s: &str) -> String {
    md_bold(&s.replace('|', "\\|"))
}

/// Bold runs as Markdown's **bold**.
fn md_bold(s: &str) -> String {
    s.replace(BOLD, "**")
}

/// Text for HTML, with its bold runs in <strong>.
fn html_text(s: &str) -> String {
    runs(s)
        .into_iter()
        .map(|(t, b)| {
            if b {
                format!("<strong>{}</strong>", esc(t))
            } else {
                esc(t)
            }
        })
        .collect()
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
                let t = md_bold(t);
                let t = if t.starts_with(['#', '>', '|']) || list_start(&t).is_some() {
                    format!("\\{t}")
                } else {
                    t
                };
                let _ = writeln!(out, "{t}");
            }
            Block::Item(n, t) => match n {
                Some(n) => {
                    let _ = writeln!(out, "{n}. {}", md_bold(t));
                }
                None => {
                    let _ = writeln!(out, "- {}", md_bold(t));
                }
            },
            Block::Table(rows, _) => {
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
            Block::Pic(..) | Block::Rule => {}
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
        if let Block::Item(n, t) = b {
            let o = n.is_some();
            if list != Some(o) {
                close(&mut out, &mut list);
                match n {
                    Some(k) if *k != 1 => {
                        let _ = writeln!(out, "<ol start=\"{k}\">");
                    }
                    Some(_) => out.push_str("<ol>\n"),
                    None => out.push_str("<ul>\n"),
                }
                list = Some(o);
            }
            let _ = writeln!(out, "<li>{}</li>", html_text(t));
            continue;
        }
        close(&mut out, &mut list);
        match b {
            Block::Heading(l, t) => {
                let _ = writeln!(out, "<h{l}>{}</h{l}>", esc(t));
            }
            Block::Para(t) => {
                let _ = writeln!(out, "<p>{}</p>", html_text(t));
            }
            Block::Table(rows, _) => {
                out.push_str("<table>\n");
                for (k, r) in rows.iter().enumerate() {
                    let tag = if k == 0 { "th" } else { "td" };
                    out.push_str("<tr>");
                    for c in r {
                        let _ = write!(out, "<{tag}>{}</{tag}>", html_text(c));
                    }
                    out.push_str("</tr>\n");
                }
                out.push_str("</table>\n");
            }
            Block::Page(k) => {
                let _ = writeln!(out, "</section>\n<hr>\n<section id=\"page-{k}\">");
            }
            Block::Item(..) | Block::Pic(..) | Block::Rule => {}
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

/// A picture as placed on its page: its bytes, and its top edge and size in points.
pub(crate) struct Placed {
    pub bytes: Vec<u8>,
    pub ext: &'static str,
    pub top: f32,
    pub w: f32,
    pub h: f32,
}

/// Top, width and height of an object on the page.
fn spot(o: &PdfPageObject) -> Option<(f32, f32, f32)> {
    let q = o.bounds().ok()?;
    Some((q.top().value, q.width().value, q.height().value))
}

/// `outer` is the placement of the form a picture sits in: inside a form, an object's
/// own bounds are in the form's space, not the page's.
fn grab(
    doc: &PdfDocument,
    o: &PdfPageObject,
    outer: Option<(f32, f32, f32)>,
    out: &mut Vec<Placed>,
    seen: &mut HashSet<u64>,
) {
    if let Some(img) = o.as_image_object() {
        let raw = img.get_raw_image_data().unwrap_or_default();
        // The picture as drawn, with its soft mask (a logo's see-through background).
        let drawn = img.get_processed_image(doc).ok();
        let see_through = drawn
            .as_ref()
            .is_some_and(|p| p.color().has_alpha() && p.to_rgba8().pixels().any(|x| x.0[3] < 250));
        let (bytes, ext) = if raw.starts_with(&[0xFF, 0xD8, 0xFF]) && !see_through {
            (raw, "jpg")
        } else {
            let pic = match drawn.filter(|_| see_through) {
                Some(p) => p,
                None => match img.get_raw_image() {
                    Ok(p) => p,
                    Err(_) => return,
                },
            };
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
            (v, "png")
        };
        let mut h = std::collections::hash_map::DefaultHasher::new();
        bytes.hash(&mut h);
        if seen.insert(h.finish()) {
            let (top, w, h) = outer.or_else(|| spot(o)).unwrap_or((f32::MAX, 0.0, 0.0));
            out.push(Placed {
                bytes,
                ext,
                top,
                w,
                h,
            });
        }
    } else if let Some(f) = o.as_x_object_form_object() {
        let here = outer.or_else(|| spot(o));
        for x in f.iter() {
            grab(doc, &x, here, out, seen);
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
                    grab(doc, &o, None, &mut here, &mut seen);
                }
                here.into_iter().map(|x| (x.bytes, x.ext)).collect()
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

    /// The blocks with table looks left out, to compare what they say.
    fn bare(b: &[Block]) -> Vec<Block> {
        b.iter()
            .map(|x| match x {
                Block::Table(r, _) => Block::Table(r.clone(), Look::default()),
                x => x.clone(),
            })
            .collect()
    }

    fn line(y: f32, size: f32, bold: bool, cells: &[(f32, &str)]) -> Line {
        let (lx, lt) = cells[cells.len() - 1];
        Line {
            y,
            x0: cells[0].0,
            x1: lx + lt.chars().count() as f32 * size * 0.5,
            size,
            bold,
            cells: cells.iter().map(|(x, t)| (*x, t.to_string())).collect(),
            ends: cells
                .iter()
                .map(|(x, t)| x + t.chars().count() as f32 * size * 0.5)
                .collect(),
            grid: 0,
            shade: None,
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
        let b = blocks(
            &[
                page,
                vec![line(800.0, 11.0, false, &[(50.0, "Next page.")])],
            ],
            &[],
        );
        assert_eq!(
            bare(&b),
            vec![
                Block::Heading(1, "Annual report".into()),
                Block::Para("Sales grew in every region this year.".into()),
                Block::Item(None, "Fewer returns".into()),
                Block::Item(Some(2), "Faster delivery".into()),
                Block::Table(
                    vec![
                        vec!["Region".into(), "Sales".into()],
                        vec!["North".into(), "1,200".into()],
                        vec!["South".into(), "980".into()],
                    ],
                    Look::default()
                ),
                Block::Page(2),
                Block::Para("Next page.".into()),
            ]
        );
        let md = markdown(&b);
        assert!(md.contains("# Annual report\n"), "{md}");
        assert!(md.contains("- Fewer returns\n2. Faster delivery\n"), "{md}");
        assert!(
            md.contains("| Region | Sales |\n|---|---|\n| North | 1,200 |"),
            "{md}"
        );
        let h = html("r", &b);
        assert!(
            h.contains("<h1>Annual report</h1>")
                && h.contains("<ul>\n<li>Fewer returns</li>\n</ul>\n<ol start=\"2\">"),
            "{h}"
        );
        assert!(h.contains("<section id=\"page-2\">"), "{h}");
    }

    #[test]
    fn tables_written_column_by_column_wrapped_cells_and_stray_punctuation() {
        // The PDF wrote the first column, then the second: one short line per cell.
        let cells = vec![
            line(700.0, 11.0, false, &[(50.0, "Item")]),
            line(686.0, 11.0, false, &[(50.0, "Pen")]),
            line(658.0, 11.0, false, &[(50.0, "Ruler")]),
            line(700.0, 11.0, false, &[(300.0, "Notes")]),
            line(686.0, 11.0, false, &[(300.0, "Blue ink, fine")]),
            line(674.0, 11.0, false, &[(300.0, "point")]),
            line(658.0, 11.0, false, &[(300.0, "Steel")]),
            line(
                400.0,
                11.0,
                false,
                &[(
                    50.0,
                    "A long closing line of prose that runs right across the page",
                )],
            ),
        ];
        let rows = merge_rows(cells);
        assert_eq!(rows[0].text(), "Item Notes");
        assert_eq!(rows[1].text(), "Pen Blue ink, fine");
        assert_eq!(rows[2].text(), "Ruler Steel");
        assert_eq!(
            rows[3].text(),
            "point",
            "the wrapped part stays a line of its own"
        );
        // The wrapped part comes last in the PDF, yet joins the cell above it.
        let b = blocks(&[rows], &[]);
        assert_eq!(
            bare(&b)[0],
            Block::Table(
                vec![
                    vec!["Item".into(), "Notes".into()],
                    vec!["Pen".into(), "Blue ink, fine point".into()],
                    vec!["Ruler".into(), "Steel".into()],
                ],
                Look::default()
            )
        );
        assert!(matches!(&b[1], Block::Para(t) if t.starts_with("A long closing")));
        // A semicolon or colon spaced away from its word stays with it.
        assert_eq!(
            tidy(vec![
                (50.0, 80.0, "Total".into()),
                (120.0, 124.0, ";".into()),
                (200.0, 230.0, "Due :".into())
            ]),
            vec![
                (50.0, 124.0, "Total;".to_string()),
                (200.0, 230.0, "Due :".to_string())
            ]
        );
        // Justified prose with wide but even word gaps is one cell, not a table row.
        let g = |c: char, x0: f32| Glyph {
            c,
            x0,
            x1: x0 + 5.0,
            y: 0.0,
            size: 10.0,
            bold: false,
            space: false,
        };
        let mut glyphs: Vec<Glyph> = "abcdefghij"
            .chars()
            .enumerate()
            .map(|(k, c)| g(c, k as f32 * 19.0))
            .collect();
        let mut out = Vec::new();
        to_line(&mut glyphs, &mut out);
        assert_eq!(out[0].cells.len(), 1, "{:?}", out[0].cells);
    }

    #[test]
    fn pictures_land_where_they_sit_and_numbers_stay() {
        let page = vec![
            line(800.0, 11.0, false, &[(50.0, "Above the photo.")]),
            line(500.0, 11.0, false, &[(50.0, "Below the photo.")]),
            line(480.0, 11.0, false, &[(50.0, "3. Third step")]),
            line(466.0, 11.0, false, &[(50.0, "\u{f0b7} Symbol bullet")]),
        ];
        let b = blocks(
            &[page],
            &[vec![(200.0, Block::Pic(0, 0)), (700.0, Block::Pic(0, 1))]],
        );
        assert_eq!(
            b,
            vec![
                Block::Para("Above the photo.".into()),
                Block::Pic(0, 1),
                Block::Para("Below the photo.".into()),
                Block::Item(Some(3), "Third step".into()),
                Block::Item(None, "Symbol bullet".into()),
                Block::Pic(0, 0),
            ]
        );
    }

    #[test]
    fn ruled_tables_fill_in_lines_and_separators_are_read_from_the_drawing() {
        let rule = |l: f32, r: f32, y: f32| ([l, y - 0.4, r, y + 0.4], None);
        let side = |x: f32, b: f32, t: f32| ([x - 0.4, b, x + 0.4, t], None);
        let mut shapes = vec![
            // A ruled table: three columns, three rows, the header shaded.
            side(50.0, 340.0, 400.0),
            side(100.0, 340.0, 400.0),
            side(300.0, 340.0, 400.0),
            side(500.0, 340.0, 400.0),
            ([50.0, 380.0, 500.0, 400.0], Some("D9E2F3".to_string())),
            // A line to write a name on, and one across the page.
            rule(150.0, 300.0, 498.0),
            rule(50.0, 500.0, 600.0),
        ];
        shapes.extend([400.0, 380.0, 360.0, 340.0].map(|y| rule(50.0, 500.0, y)));
        let lines = vec![
            line(620.0, 9.0, false, &[(50.0, "A form to fill in by hand.")]),
            line(500.0, 9.0, true, &[(50.0, "Team name")]),
            line(
                385.0,
                9.0,
                true,
                &[(55.0, "#"), (105.0, "Full name"), (305.0, "Date")],
            ),
            line(365.0, 9.0, false, &[(55.0, "1")]),
            line(345.0, 9.0, false, &[(55.0, "2")]),
        ];
        let (got, seps) = read_drawing(lines, &shapes);
        assert_eq!(seps, vec![600.0]);
        let field = got.iter().find(|l| l.text().starts_with("Team")).unwrap();
        assert_eq!(field.cells.len(), 2, "the label and its blank");
        assert!(field.cells[1].1.is_empty());
        let b = blocks(&[got], &[]);
        let Some(Block::Table(rows, look)) = b
            .iter()
            .find(|x| matches!(x, Block::Table(_, l) if l.ruled))
        else {
            panic!("no ruled table: {b:?}")
        };
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[0], vec!["#", "Full name", "Date"]);
        assert_eq!(rows[2], vec!["2", "", ""], "blank cells stay blank");
        assert_eq!(look.widths, vec![50.0, 200.0, 200.0]);
        assert_eq!(look.shade.as_deref(), Some("D9E2F3"));
        // A bold number before a bold lead-in is still a list item.
        let (n, rest) = list_start(&format!("{BOLD}2. Use only{BOLD} for this")).unwrap();
        assert_eq!(n, Some(2));
        assert_eq!(runs(&rest), vec![("Use only", true), (" for this", false)]);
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
