//! Documents into PDF: plain text, Markdown, HTML, EPUB, Word, PowerPoint and Excel, laid out by our own
//! renderer (`doc`). Headings, paragraphs, lists, tables and pictures come across; exact layout,
//! fonts and inline styling (one bold word in a sentence) do not.

use std::collections::HashMap;
use std::io::Read as _;

use base64::Engine as _;

use crate::Error;
use crate::doc::{Block, Col, Doc};

mod opens;
use crate::pdf::{Op, Out, pdf_name, user};
pub(crate) use opens::{mail, mobi_epub};

const PDF: &str = "application/pdf";

// ---------- a forgiving XML / HTML reader ----------

#[derive(Debug, PartialEq)]
enum Tok {
    /// Name (lower case, prefix kept: "w:p"), attributes, self-closing.
    Open(String, Vec<(String, String)>, bool),
    Close(String),
    Text(String),
}

fn entity(s: &str) -> Option<char> {
    Some(match s {
        "amp" => '&',
        "lt" => '<',
        "gt" => '>',
        "quot" => '"',
        "apos" => '\'',
        "nbsp" => '\u{a0}',
        "ndash" => '–',
        "mdash" => '—',
        "hellip" => '…',
        "copy" => '©',
        "reg" => '®',
        "trade" => '™',
        "lsquo" => '‘',
        "rsquo" => '’',
        "ldquo" => '“',
        "rdquo" => '”',
        "bull" => '•',
        "middot" => '·',
        "euro" => '€',
        "pound" => '£',
        "deg" => '°',
        "times" => '×',
        _ if s.starts_with("#x") || s.starts_with("#X") => {
            char::from_u32(u32::from_str_radix(&s[2..], 16).ok()?)?
        }
        _ if s.starts_with('#') => char::from_u32(s[1..].parse().ok()?)?,
        _ => return None,
    })
}

fn unescape(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        match rest[1..]
            .find(';')
            .filter(|&j| j <= 10)
            .and_then(|j| entity(&rest[1..=j]).map(|c| (c, j)))
        {
            Some((c, j)) => {
                out.push(c);
                rest = &rest[j + 2..];
            }
            None => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

fn attrs(s: &str) -> Vec<(String, String)> {
    let mut v = Vec::new();
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        while i < b.len() && (b[i].is_ascii_whitespace() || b[i] == b'/') {
            i += 1;
        }
        let k0 = i;
        while i < b.len() && !b[i].is_ascii_whitespace() && b[i] != b'=' && b[i] != b'/' {
            i += 1;
        }
        if k0 == i {
            break;
        }
        let key = s[k0..i].to_ascii_lowercase();
        while i < b.len() && b[i].is_ascii_whitespace() {
            i += 1;
        }
        let mut val = String::new();
        if i < b.len() && b[i] == b'=' {
            i += 1;
            while i < b.len() && b[i].is_ascii_whitespace() {
                i += 1;
            }
            if i < b.len() && (b[i] == b'"' || b[i] == b'\'') {
                let q = b[i];
                let v0 = i + 1;
                i = v0;
                while i < b.len() && b[i] != q {
                    i += 1;
                }
                val = unescape(&s[v0..i.min(b.len())]);
                i += 1;
            } else {
                let v0 = i;
                while i < b.len() && !b[i].is_ascii_whitespace() {
                    i += 1;
                }
                val = unescape(&s[v0..i]);
            }
        }
        v.push((key, val));
    }
    v
}

fn tokens(s: &str) -> Vec<Tok> {
    let mut out = Vec::new();
    let mut rest = s;
    let mut raw: Option<String> = None;
    while !rest.is_empty() {
        // Inside script and style everything up to the closing tag is skipped.
        if let Some(name) = raw.take() {
            let close = format!("</{name}");
            let at = rest.to_ascii_lowercase().find(&close).unwrap_or(rest.len());
            rest = &rest[at..];
            continue;
        }
        let Some(lt) = rest.find('<') else {
            out.push(Tok::Text(unescape(rest)));
            break;
        };
        if lt > 0 {
            out.push(Tok::Text(unescape(&rest[..lt])));
        }
        rest = &rest[lt..];
        let skip_to =
            |rest: &str, end: &str| rest.find(end).map(|i| i + end.len()).unwrap_or(rest.len());
        if rest.starts_with("<!--") {
            rest = &rest[skip_to(rest, "-->")..];
        } else if let Some(r) = rest.strip_prefix("<![CDATA[") {
            let e = r.find("]]>").unwrap_or(r.len());
            out.push(Tok::Text(r[..e].to_string()));
            rest = &r[(e + 3).min(r.len())..];
        } else if rest.starts_with("<?") || rest.starts_with("<!") {
            rest = &rest[skip_to(rest, ">")..];
        } else {
            let end = rest.find('>').unwrap_or(rest.len() - 1);
            let inner = &rest[1..end];
            rest = &rest[(end + 1).min(rest.len())..];
            if let Some(n) = inner.strip_prefix('/') {
                out.push(Tok::Close(n.trim().to_ascii_lowercase()));
                continue;
            }
            let name_end = inner
                .find(|c: char| c.is_whitespace() || c == '/')
                .unwrap_or(inner.len());
            let name = inner[..name_end].to_ascii_lowercase();
            if name.is_empty() {
                out.push(Tok::Text("<".into()));
                continue;
            }
            let selfc = inner.ends_with('/');
            if (name == "script" || name == "style") && !selfc {
                raw = Some(name.clone());
            }
            out.push(Tok::Open(name, attrs(&inner[name_end..]), selfc));
        }
    }
    out
}

fn attr<'a>(a: &'a [(String, String)], k: &str) -> Option<&'a str> {
    a.iter().find(|(n, _)| n == k).map(|(_, v)| v.as_str())
}

/// The part of a name after its prefix: "w:p" → "p".
fn local(n: &str) -> &str {
    n.rsplit(':').next().unwrap_or(n)
}

// ---------- building the document ----------

/// Heading sizes by level, for 10.5pt body text.
const H: [f32; 6] = [22.0, 17.0, 14.0, 12.0, 11.0, 10.5];

#[derive(Default)]
struct Build {
    blocks: Vec<Block>,
    size: f32,
    pictures: usize,
    skipped: usize,
}

impl Build {
    fn new() -> Self {
        Build {
            size: 10.5,
            ..Default::default()
        }
    }
    fn text(&mut self, t: &str, size: f32, bold: bool, color: &str) {
        let t = t.trim_end();
        if t.trim().is_empty() {
            return;
        }
        self.blocks.push(Block::Text {
            text: t.to_string(),
            size,
            bold,
            color: color.into(),
            align: String::new(),
            gap: size * 0.6,
        });
    }
    fn para(&mut self, t: &str) {
        self.text(t, self.size, false, "");
    }
    fn heading(&mut self, level: usize, t: &str) {
        let s = H[level.clamp(1, 6) - 1] * self.size / 10.5;
        if !self.blocks.is_empty() {
            self.blocks.push(Block::Space { mm: s * 0.15 });
        }
        self.text(t, s, true, "");
    }
    fn item(&mut self, depth: usize, mark: &str, t: &str) {
        let t = t.trim();
        if t.is_empty() {
            return;
        }
        let pad = depth.min(6) as f32 * 6.0;
        self.blocks.push(Block::Row {
            // Column weights, in about-mm of a 170 mm text width.
            cols: vec![pad + 7.0, 163.0 - pad],
            cells: vec![
                vec![Block::Text {
                    text: mark.into(),
                    size: self.size,
                    bold: false,
                    color: String::new(),
                    align: "right".into(),
                    gap: 0.0,
                }],
                vec![Block::Text {
                    text: t.into(),
                    size: self.size,
                    bold: false,
                    color: String::new(),
                    align: String::new(),
                    gap: 0.0,
                }],
            ],
            height_mm: 0.0,
            border: String::new(),
            fill: String::new(),
            pad_mm: 0.0,
            gap_mm: 2.0,
        });
        self.blocks.push(Block::Space { mm: 1.2 });
    }
    fn code(&mut self, t: &str) {
        if t.trim().is_empty() {
            return;
        }
        self.blocks.push(Block::Row {
            cols: vec![1.0],
            cells: vec![vec![Block::Text {
                text: t.trim_end().into(),
                size: self.size * 0.85,
                bold: false,
                color: "#333333".into(),
                align: String::new(),
                gap: 0.0,
            }]],
            height_mm: 0.0,
            border: String::new(),
            fill: "#f1f1f1".into(),
            pad_mm: 3.0,
            gap_mm: 0.0,
        });
        self.blocks.push(Block::Space { mm: 2.0 });
    }
    fn quote(&mut self, t: &str) {
        if t.trim().is_empty() {
            return;
        }
        self.blocks.push(Block::Row {
            cols: vec![6.0, 164.0],
            cells: vec![
                vec![],
                vec![Block::Text {
                    text: t.trim().into(),
                    size: self.size,
                    bold: false,
                    color: "#555555".into(),
                    align: String::new(),
                    gap: 0.0,
                }],
            ],
            height_mm: 0.0,
            border: String::new(),
            fill: String::new(),
            pad_mm: 0.0,
            gap_mm: 4.0,
        });
        self.blocks.push(Block::Space { mm: 2.0 });
    }
    fn table(&mut self, mut rows: Vec<Vec<String>>, head: bool) {
        rows.retain(|r| r.iter().any(|c| !c.trim().is_empty()));
        let n = rows.iter().map(Vec::len).max().unwrap_or(0);
        if n == 0 {
            return;
        }
        for r in &mut rows {
            r.resize(n, String::new());
        }
        // Columns as wide as their longest text, within reason.
        let cols = (0..n)
            .map(|i| {
                let w = rows
                    .iter()
                    .map(|r| r[i].chars().count())
                    .max()
                    .unwrap_or(1)
                    .clamp(3, 40) as f32;
                let num = rows.iter().skip(usize::from(head)).all(|r| {
                    r[i].is_empty()
                        || r[i]
                            .trim()
                            .trim_end_matches('%')
                            .replace([',', ' '], "")
                            .parse::<f64>()
                            .is_ok()
                });
                Col {
                    w,
                    align: if num { "right".into() } else { String::new() },
                }
            })
            .collect();
        let head_row = if head { rows.remove(0) } else { vec![] };
        self.blocks.push(Block::Table {
            cols,
            head: head_row,
            rows,
            size: (self.size - 1.5).max(7.0),
            fill: if head {
                "#eeeeee".into()
            } else {
                String::new()
            },
            lines: "#d8d8d8".into(),
            bold_rows: vec![],
        });
        self.blocks.push(Block::Space { mm: 3.0 });
    }
    fn picture(&mut self, bytes: &[u8], width_mm: f32) {
        // Only pictures the renderer can read; others (EMF, SVG) are counted and left out.
        if crate::image::decode(bytes).is_err() {
            self.skipped += 1;
            return;
        }
        self.pictures += 1;
        self.blocks.push(Block::Image {
            data: base64::engine::general_purpose::STANDARD.encode(bytes),
            width_mm: width_mm.clamp(0.0, 400.0),
            height_mm: 0.0,
            align: "center".into(),
        });
    }
    fn brk(&mut self) {
        if !self.blocks.is_empty() && !matches!(self.blocks.last(), Some(Block::Break)) {
            self.blocks.push(Block::Break);
        }
    }
}

fn squash_ws(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut space = false;
    for c in s.chars() {
        if c.is_whitespace() && c != '\u{a0}' {
            space = true;
        } else {
            if space && !out.is_empty() && !out.ends_with('\n') {
                out.push(' ');
            }
            space = false;
            out.push(if c == '\u{a0}' { ' ' } else { c });
        }
    }
    if space && !out.is_empty() && !out.ends_with('\n') {
        out.push(' ');
    }
    out
}

// ---------- plain text and Markdown ----------

fn text_to_blocks(b: &mut Build, s: &str) {
    for para in s.replace("\r\n", "\n").split("\n\n") {
        b.para(para.trim_matches('\n'));
    }
}

/// Inline Markdown to plain text: emphasis marks dropped, links kept as their text.
fn inline_md(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let c: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < c.len() {
        match c[i] {
            '\\' if i + 1 < c.len() => {
                out.push(c[i + 1]);
                i += 2;
            }
            '!' if c.get(i + 1) == Some(&'[') => {
                // Pictures by path can't be read here; keep their alt text.
                let rest: String = c[i + 2..].iter().collect();
                if let Some(e) = rest
                    .find("](")
                    .and_then(|e| rest[e..].find(')').map(|p| (e, e + p)))
                {
                    out.push_str(&rest[..e.0]);
                    i += 2 + rest[..=e.1].chars().count();
                } else {
                    out.push('!');
                    i += 1;
                }
            }
            '[' => {
                let rest: String = c[i + 1..].iter().collect();
                if let Some(e) = rest
                    .find("](")
                    .and_then(|e| rest[e..].find(')').map(|p| (e, e + p)))
                {
                    out.push_str(&inline_md(&rest[..e.0]));
                    i += 1 + rest[..=e.1].chars().count();
                } else {
                    out.push('[');
                    i += 1;
                }
            }
            '*' | '_' | '`' | '~' => {
                // A run of marks next to a word is emphasis; a lone one between spaces is text.
                let mut j = i;
                while j < c.len() && c[j] == c[i] {
                    j += 1;
                }
                let before = i > 0 && !c[i - 1].is_whitespace();
                let after = j < c.len() && !c[j].is_whitespace();
                if !before && !after || c[i] == '_' && before && after {
                    out.extend(&c[i..j]);
                } else if c[i] == '*' || c[i] == '_' {
                    // * italic, ** bold, *** both: switches the PDF writer reads inside text.
                    let n = j - i;
                    if n >= 2 {
                        out.push(crate::doc::BOLD);
                    }
                    if n != 2 {
                        out.push(crate::doc::ITALIC);
                    }
                }
                i = j;
            }
            ch => {
                out.push(ch);
                i += 1;
            }
        }
    }
    out
}

fn md_cells(line: &str) -> Vec<String> {
    let t = line.trim().trim_start_matches('|').trim_end_matches('|');
    t.split('|').map(|c| inline_md(c.trim())).collect()
}

fn is_md_sep(line: &str) -> bool {
    let t = line.trim();
    t.contains('-') && t.chars().all(|c| matches!(c, '|' | '-' | ':' | ' '))
}

fn list_mark(t: &str) -> Option<(String, &str)> {
    for m in ["- ", "* ", "+ "] {
        if let Some(r) = t.strip_prefix(m) {
            let r = r
                .strip_prefix("[ ] ")
                .map(|r| ("☐", r))
                .or_else(|| r.strip_prefix("[x] ").map(|r| ("☑", r)));
            return Some(match r {
                Some((m, r)) => (m.into(), r),
                None => ("•".into(), &t[2..]),
            });
        }
    }
    let d = t.find(|c: char| !c.is_ascii_digit())?;
    if d > 0 && d < 10 && (t[d..].starts_with(". ") || t[d..].starts_with(") ")) {
        return Some((format!("{}.", &t[..d]), &t[d + 2..]));
    }
    None
}

fn markdown(b: &mut Build, s: &str) {
    let lines: Vec<&str> = s.lines().collect();
    let mut para = String::new();
    let flush = |b: &mut Build, p: &mut String| {
        b.para(&inline_md(p.trim()));
        p.clear();
    };
    let mut i = 0;
    while i < lines.len() {
        let line = lines[i];
        let t = line.trim_start();
        let indent = line.len() - t.len();
        if t.is_empty() {
            flush(b, &mut para);
        } else if t.starts_with("```") || t.starts_with("~~~") {
            flush(b, &mut para);
            let fence = &t[..3];
            let mut code = Vec::new();
            i += 1;
            while i < lines.len() && !lines[i].trim_start().starts_with(fence) {
                code.push(lines[i]);
                i += 1;
            }
            b.code(&code.join("\n"));
        } else if let Some(h) = t
            .strip_prefix('#')
            .map(|_| t.chars().take_while(|c| *c == '#').count())
            .filter(|h| *h <= 6 && t[*h..].starts_with(' '))
        {
            flush(b, &mut para);
            b.heading(h, &inline_md(t[h..].trim().trim_end_matches('#').trim()));
        } else if para.is_empty() && i + 1 < lines.len() && is_setext(lines[i + 1]).is_some() {
            b.heading(is_setext(lines[i + 1]).unwrap(), &inline_md(t.trim()));
            i += 1;
        } else if matches!(t.replace(' ', "").as_str(), "---" | "***" | "___")
            || t.replace(' ', "").chars().all(|c| c == '-')
                && t.replace(' ', "").len() >= 3
                && para.is_empty()
        {
            flush(b, &mut para);
            b.blocks.push(Block::Rule {
                color: String::new(),
                width: 0.5,
            });
        } else if t.starts_with('|') && i + 1 < lines.len() && is_md_sep(lines[i + 1]) {
            flush(b, &mut para);
            let mut rows = vec![md_cells(t)];
            i += 2;
            while i < lines.len() && lines[i].trim().starts_with('|') {
                rows.push(md_cells(lines[i]));
                i += 1;
            }
            b.table(rows, true);
            continue;
        } else if let Some(q) = t.strip_prefix('>') {
            flush(b, &mut para);
            let mut quote = vec![q.trim().to_string()];
            while i + 1 < lines.len() && lines[i + 1].trim_start().starts_with('>') {
                i += 1;
                quote.push(lines[i].trim_start()[1..].trim().to_string());
            }
            b.quote(&inline_md(&quote.join(" ")));
        } else if let Some((mark, rest)) = list_mark(t) {
            flush(b, &mut para);
            let mut text = rest.to_string();
            // Lines that continue the item without a mark of their own.
            while i + 1 < lines.len() {
                let n = lines[i + 1].trim_start();
                if n.is_empty()
                    || list_mark(n).is_some()
                    || n.starts_with('#')
                    || n.starts_with('>')
                    || n.starts_with("```")
                {
                    break;
                }
                text.push(' ');
                text.push_str(n);
                i += 1;
            }
            b.item(indent / 2, &mark, &inline_md(&text));
        } else if indent >= 4 && para.is_empty() {
            let mut code = vec![&line[4.min(line.len())..]];
            while i + 1 < lines.len()
                && (lines[i + 1].starts_with("    ") || lines[i + 1].trim().is_empty())
            {
                i += 1;
                code.push(&lines[i][4.min(lines[i].len())..]);
            }
            b.code(&code.join("\n"));
        } else {
            if !para.is_empty() {
                // Two spaces or a backslash at the end of a line is a line break.
                para.push(if para.ends_with("  ") || para.ends_with('\\') {
                    '\n'
                } else {
                    ' '
                });
                if para.ends_with("\\\n") {
                    para.truncate(para.len() - 2);
                    para.push('\n');
                }
            }
            para.push_str(t.trim_end_matches(' ').trim_end_matches('\\'));
            if line.ends_with("  ") || line.ends_with('\\') {
                para.push_str("  ");
            }
        }
        i += 1;
    }
    flush(b, &mut para);
}

fn is_setext(l: &str) -> Option<usize> {
    let t = l.trim();
    if t.len() >= 2 && t.chars().all(|c| c == '=') {
        Some(1)
    } else if t.len() >= 2 && t.chars().all(|c| c == '-') {
        Some(2)
    } else {
        None
    }
}

// ---------- HTML (and the chapters of an EPUB) ----------

/// Reads pictures an HTML page points at (inside an EPUB); `None` when there's nowhere to read from.
type Fetch<'a> = &'a mut dyn FnMut(&str) -> Option<Vec<u8>>;

fn data_url(src: &str) -> Option<Vec<u8>> {
    let (head, data) = src.strip_prefix("data:")?.split_once(',')?;
    if head.ends_with(";base64") {
        base64::engine::general_purpose::STANDARD
            .decode(data.trim())
            .ok()
    } else {
        None
    }
}

/// A <br>, kept through whitespace squashing.
const BR: char = '\u{E000}';

fn html(b: &mut Build, s: &str, fetch: Fetch) {
    let toks = tokens(s);
    let mut text = String::new();
    // What the text in hand is: 0 paragraph, 1-6 heading, 7 list item, 8 preformatted, 9 quote.
    let mut kind = 0usize;
    let mut lists: Vec<(bool, usize)> = Vec::new();
    let mut item_mark = String::new();
    let mut table: Option<(Vec<Vec<String>>, bool)> = None;
    let mut cell: Option<String> = None;
    let mut in_head = false;
    let mut title = String::new();
    let mut in_title = false;
    let mut quote = 0usize;

    let flush = |b: &mut Build, text: &mut String, kind: usize, mark: &str, depth: usize| {
        let t = if kind == 8 {
            text.trim_matches('\n').to_string()
        } else {
            squash_ws(text)
                .trim()
                .replace(BR, "\n")
                .replace(" \n", "\n")
                .replace("\n ", "\n")
        };
        text.clear();
        if t.is_empty() {
            return;
        }
        match kind {
            1..=6 => b.heading(kind, &t),
            7 => b.item(depth.saturating_sub(1), mark, &t),
            8 => b.code(&t),
            9 => b.quote(&t),
            _ => b.para(&t),
        }
    };

    for tok in toks {
        match tok {
            Tok::Text(t) => {
                if in_title {
                    title.push_str(&t);
                } else if in_head {
                } else if let Some(c) = cell.as_mut() {
                    c.push_str(&t);
                } else {
                    text.push_str(&t);
                }
            }
            Tok::Open(name, a, selfc) => {
                let n = local(&name);
                match n {
                    "head" => in_head = !selfc,
                    "title" if in_head => in_title = true,
                    "br" => {
                        if let Some(c) = cell.as_mut() {
                            c.push(' ');
                        } else {
                            text.push(BR);
                        }
                    }
                    "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        kind = n[1..].parse().unwrap_or(1);
                    }
                    "p" | "div" | "section" | "article" | "header" | "footer" | "main"
                    | "figure" | "figcaption" | "dd" | "dt" | "address" => {
                        if cell.is_none() {
                            flush(b, &mut text, kind, &item_mark, lists.len());
                            if kind != 7 {
                                kind = if quote > 0 { 9 } else { 0 };
                            }
                        }
                    }
                    "blockquote" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        quote += 1;
                        kind = 9;
                    }
                    "pre" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        kind = 8;
                    }
                    "ul" | "ol" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        let start = attr(&a, "start").and_then(|s| s.parse().ok()).unwrap_or(1);
                        lists.push((n == "ol", start));
                        kind = 0;
                    }
                    "li" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        kind = 7;
                        item_mark = match lists.last_mut() {
                            Some((true, k)) => {
                                *k += 1;
                                format!("{}.", *k - 1)
                            }
                            _ => "•".into(),
                        };
                    }
                    "hr" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        b.blocks.push(Block::Rule {
                            color: String::new(),
                            width: 0.5,
                        });
                    }
                    "table" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        table = Some((vec![], false));
                    }
                    "tr" => {
                        if let Some((rows, _)) = table.as_mut() {
                            rows.push(vec![]);
                        }
                    }
                    "td" | "th" => {
                        if let Some((rows, head)) = table.as_mut() {
                            if n == "th" && rows.len() == 1 {
                                *head = true;
                            }
                            if rows.is_empty() {
                                rows.push(vec![]);
                            }
                            cell = Some(String::new());
                        }
                    }
                    "img" | "image" => {
                        let src = attr(&a, "src")
                            .or_else(|| attr(&a, "xlink:href"))
                            .or_else(|| attr(&a, "href"))
                            .unwrap_or("");
                        let bytes = data_url(src).or_else(|| fetch(src));
                        match bytes {
                            Some(bytes) => {
                                flush(b, &mut text, kind, &item_mark, lists.len());
                                let w = attr(&a, "width")
                                    .and_then(|w| w.trim_end_matches("px").parse::<f32>().ok())
                                    .map(|px| px * 0.2646)
                                    .unwrap_or(0.0);
                                b.picture(&bytes, w);
                            }
                            None => {
                                if let Some(alt) = attr(&a, "alt").filter(|s| !s.is_empty()) {
                                    text.push_str(&format!(" [{alt}] "));
                                }
                                if !src.is_empty() {
                                    b.skipped += 1;
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }
            Tok::Close(name) => {
                let n = local(&name);
                match n {
                    "head" => in_head = false,
                    "title" => in_title = false,
                    "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "pre" | "li" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        kind = if quote > 0 { 9 } else { 0 };
                    }
                    "p" | "div" | "section" | "article" | "figcaption" | "dd" | "dt" => {
                        if cell.is_none() {
                            flush(b, &mut text, kind, &item_mark, lists.len());
                        }
                    }
                    "blockquote" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        quote = quote.saturating_sub(1);
                        kind = if quote > 0 { 9 } else { 0 };
                    }
                    "ul" | "ol" => {
                        flush(b, &mut text, kind, &item_mark, lists.len());
                        lists.pop();
                        kind = 0;
                    }
                    "td" | "th" => {
                        if let (Some((rows, _)), Some(c)) = (table.as_mut(), cell.take()) {
                            rows.last_mut()
                                .unwrap()
                                .push(squash_ws(&c).trim().to_string());
                        }
                    }
                    "table" => {
                        if let Some((rows, head)) = table.take() {
                            b.table(rows, head);
                        }
                    }
                    _ => {}
                }
            }
        }
    }
    flush(b, &mut text, kind, &item_mark, lists.len());
    if b.blocks.is_empty() && !title.trim().is_empty() {
        b.heading(1, title.trim());
    }
}

fn html_title(s: &str) -> String {
    let low = s.to_ascii_lowercase();
    match (low.find("<title"), low.find("</title>")) {
        (Some(a), Some(z)) if a < z => s[a..z]
            .split_once('>')
            .map(|(_, t)| squash_ws(&unescape(t)).trim().to_string())
            .unwrap_or_default(),
        _ => String::new(),
    }
}

// ---------- ZIP-based formats ----------

fn zip_read(z: &mut zip::ZipArchive<std::io::Cursor<&[u8]>>, path: &str) -> Option<Vec<u8>> {
    let path = path.trim_start_matches('/');
    let mut f = z.by_name(path).ok()?;
    // A part far larger than the document itself is a zip bomb; stop there.
    if f.size() > 512 << 20 {
        return None;
    }
    let mut v = Vec::with_capacity(f.size() as usize);
    f.read_to_end(&mut v).ok()?;
    Some(v)
}

fn zip_text(z: &mut zip::ZipArchive<std::io::Cursor<&[u8]>>, path: &str) -> Option<String> {
    zip_read(z, path).map(|v| String::from_utf8_lossy(&v).into_owned())
}

fn open_zip<'a>(
    b: &'a [u8],
    what: &str,
) -> Result<zip::ZipArchive<std::io::Cursor<&'a [u8]>>, Error> {
    zip::ZipArchive::new(std::io::Cursor::new(b))
        .map_err(|_| Error::User(format!("This isn't a {what} file, or it's damaged.")))
}

/// A path relative to the folder of `base` ("word/document.xml" + "media/a.png" = "word/media/a.png").
fn join(base: &str, rel: &str) -> String {
    let rel = rel.split(['#', '?']).next().unwrap_or("");
    let rel = percent_decode(rel);
    if let Some(r) = rel.strip_prefix('/') {
        return r.to_string();
    }
    let mut parts: Vec<&str> = base.split('/').collect();
    parts.pop();
    for p in rel.split('/') {
        match p {
            ".." => {
                parts.pop();
            }
            "." | "" => {}
            p => parts.push(p),
        }
    }
    parts.join("/")
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%'
            && i + 2 < b.len()
            && let Ok(v) =
                u8::from_str_radix(std::str::from_utf8(&b[i + 1..i + 3]).unwrap_or(""), 16)
        {
            out.push(v);
            i += 3;
            continue;
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Relationship id → target path, from the .rels part next to `part`.
fn rels(z: &mut zip::ZipArchive<std::io::Cursor<&[u8]>>, part: &str) -> HashMap<String, String> {
    let (dir, file) = part.rsplit_once('/').unwrap_or(("", part));
    let rp = if dir.is_empty() {
        format!("_rels/{file}.rels")
    } else {
        format!("{dir}/_rels/{file}.rels")
    };
    let mut m = HashMap::new();
    if let Some(x) = zip_text(z, &rp) {
        for t in tokens(&x) {
            if let Tok::Open(n, a, _) = t
                && local(&n) == "relationship"
                && let (Some(id), Some(target)) = (attr(&a, "id"), attr(&a, "target"))
            {
                if attr(&a, "targetmode") == Some("External") {
                    continue;
                }
                m.insert(id.to_string(), join(part, target));
            }
        }
    }
    m
}

// ---------- EPUB ----------

type Zip<'a> = zip::ZipArchive<std::io::Cursor<&'a [u8]>>;

/// An EPUB's title and its chapter files in reading order.
fn epub_spine(z: &mut Zip) -> Result<(String, Vec<String>), Error> {
    let container = zip_text(z, "META-INF/container.xml").ok_or_else(|| {
        Error::User("This EPUB has no table of contents file, so it can't be read.".into())
    })?;
    let opf_path = tokens(&container)
        .into_iter()
        .find_map(|t| match t {
            Tok::Open(n, a, _) if local(&n) == "rootfile" => {
                attr(&a, "full-path").map(String::from)
            }
            _ => None,
        })
        .ok_or_else(|| Error::User("This EPUB doesn't say where its chapters are.".into()))?;
    let opf = zip_text(z, &opf_path)
        .ok_or_else(|| Error::User("This EPUB's chapter list is missing.".into()))?;
    let mut items = HashMap::new();
    let mut spine = Vec::new();
    let mut title = String::new();
    let mut in_title = false;
    for t in tokens(&opf) {
        match t {
            Tok::Open(n, a, _) if local(&n) == "item" => {
                if let (Some(id), Some(h)) = (attr(&a, "id"), attr(&a, "href")) {
                    items.insert(id.to_string(), join(&opf_path, h));
                }
            }
            Tok::Open(n, a, _) if local(&n) == "itemref" => {
                if attr(&a, "linear") != Some("no")
                    && let Some(id) = attr(&a, "idref")
                {
                    spine.push(id.to_string());
                }
            }
            Tok::Open(n, _, false) if n == "dc:title" && title.is_empty() => in_title = true,
            Tok::Text(s) if in_title => title.push_str(&s),
            Tok::Close(_) => in_title = false,
            _ => {}
        }
    }
    let paths: Vec<String> = spine
        .iter()
        .filter_map(|id| items.get(id).cloned())
        .collect();
    if paths.is_empty() {
        return user("This EPUB has no chapters.");
    }
    Ok((squash_ws(&title).trim().to_string(), paths))
}

fn epub(b: &mut Build, bytes: &[u8]) -> Result<String, Error> {
    let mut z = open_zip(bytes, "EPUB")?;
    let (title, paths) = epub_spine(&mut z)?;
    for path in paths {
        let Some(page) = zip_text(&mut z, &path) else {
            continue;
        };
        b.brk();
        let mut fetch = |src: &str| zip_read(&mut z, &join(&path, src));
        html(b, &page, &mut fetch);
    }
    Ok(title)
}

// ---------- EPUB to read ----------

/// Tags a chapter keeps, with nothing else: no scripts, styles, links, forms or outside pictures.
const KEEP: [&str; 30] = [
    "p",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "em",
    "i",
    "strong",
    "b",
    "u",
    "s",
    "sub",
    "sup",
    "small",
    "ul",
    "ol",
    "li",
    "blockquote",
    "pre",
    "code",
    "table",
    "thead",
    "tbody",
    "tr",
    "td",
    "th",
    "figcaption",
    "dl",
];
/// Pictures a book carries inline, at most this many bytes in all (the rest show their description).
const BOOK_PICTURES: usize = 40 << 20;

fn esc_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn picture_mime(path: &str) -> Option<&'static str> {
    let ext = path.rsplit('.').next()?.to_ascii_lowercase();
    Some(match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        _ => return None,
    })
}

/// Reads a picture a chapter names: its bytes and type.
type BookFetch<'a> = dyn FnMut(&str) -> Option<(Vec<u8>, &'static str)> + 'a;

/// One chapter as clean HTML from the allow-list above, with its pictures inlined; and its title.
fn clean_chapter(page: &str, fetch: &mut BookFetch) -> (String, String) {
    let mut out = String::new();
    let mut head = String::new();
    let mut in_head = 0usize;
    let mut heading: Option<String> = None;
    let mut title = String::new();
    for t in tokens(page) {
        match t {
            Tok::Open(n, _, false) if local(&n) == "head" => in_head += 1,
            Tok::Close(n) if local(&n) == "head" => in_head = in_head.saturating_sub(1),
            _ if in_head > 0 => {
                if let Tok::Text(s) = t {
                    head.push_str(&s);
                }
            }
            Tok::Open(n, a, selfc) => {
                let n = local(&n).to_string();
                match n.as_str() {
                    "br" => out.push_str("<br>"),
                    "hr" => out.push_str("<hr>"),
                    "img" | "image" => {
                        let src = attr(&a, "src")
                            .or_else(|| attr(&a, "xlink:href"))
                            .or_else(|| attr(&a, "href"));
                        let alt = attr(&a, "alt").unwrap_or("");
                        match src.and_then(&mut *fetch) {
                            Some((bytes, mime)) => {
                                let data = base64::engine::general_purpose::STANDARD.encode(&bytes);
                                out.push_str(&format!(
                                    "<img src=\"data:{mime};base64,{data}\" alt=\"{}\">",
                                    esc_html(alt)
                                ));
                            }
                            None if !alt.is_empty() => out.push_str(&format!(
                                "<span class=\"alt\">[{}]</span>",
                                esc_html(alt)
                            )),
                            None => {}
                        }
                    }
                    "td" | "th" if !selfc => {
                        out.push('<');
                        out.push_str(&n);
                        for k in ["colspan", "rowspan"] {
                            if let Some(v) =
                                attr(&a, k).filter(|v| v.chars().all(|c| c.is_ascii_digit()))
                            {
                                out.push_str(&format!(" {k}=\"{v}\""));
                            }
                        }
                        out.push('>');
                    }
                    _ if KEEP.contains(&n.as_str()) && !selfc => {
                        if n.len() == 2
                            && n.starts_with('h')
                            && title.is_empty()
                            && heading.is_none()
                        {
                            heading = Some(String::new());
                        }
                        out.push_str(&format!("<{n}>"));
                    }
                    "div" | "section" | "article" | "aside" | "figure" if !selfc => out.push('\n'),
                    _ => {}
                }
            }
            Tok::Close(n) => {
                let n = local(&n);
                if KEEP.contains(&n) {
                    if n.len() == 2
                        && n.starts_with('h')
                        && let Some(h) = heading.take()
                    {
                        title = squash_ws(&h).trim().to_string();
                    }
                    out.push_str(&format!("</{n}>"));
                }
            }
            Tok::Text(s) => {
                if let Some(h) = heading.as_mut() {
                    h.push_str(&s);
                }
                out.push_str(&esc_html(&s));
            }
        }
    }
    if title.is_empty() {
        title = squash_ws(&head).trim().to_string();
    }
    (title, out)
}

/// An EPUB as JSON for the reader: {"title", "chapters": [{"title", "html"}]}.
pub fn book(bytes: &[u8]) -> Result<String, Error> {
    let mut z = open_zip(bytes, "EPUB")?;
    let (title, paths) = epub_spine(&mut z)?;
    let mut left = BOOK_PICTURES;
    let mut chapters = Vec::new();
    for path in paths {
        let Some(page) = zip_text(&mut z, &path) else {
            continue;
        };
        let mut fetch = |src: &str| {
            let p = join(&path, src);
            let mime = picture_mime(&p)?;
            let b = zip_read(&mut z, &p)?;
            (b.len() <= left).then(|| {
                left -= b.len();
                (b, mime)
            })
        };
        let (t, html) = clean_chapter(&page, &mut fetch);
        if html.trim().is_empty() {
            continue;
        }
        chapters.push(serde_json::json!({ "title": t, "html": html }));
    }
    if chapters.is_empty() {
        return user("This EPUB has no text to read.");
    }
    Ok(serde_json::json!({ "title": title, "chapters": chapters }).to_string())
}

// ---------- Word ----------

fn roman(mut n: usize) -> String {
    let mut out = String::new();
    for (v, r) in [
        (1000, "m"),
        (900, "cm"),
        (500, "d"),
        (400, "cd"),
        (100, "c"),
        (90, "xc"),
        (50, "l"),
        (40, "xl"),
        (10, "x"),
        (9, "ix"),
        (5, "v"),
        (4, "iv"),
        (1, "i"),
    ] {
        while n >= v {
            out.push_str(r);
            n -= v;
        }
    }
    out
}

/// The mark Word shows for entry k of a list level in this number format.
fn number_mark(fmt: &str, k: usize) -> String {
    let letter = |base: u8| {
        let (mut n, mut s) = (k, Vec::new());
        while n > 0 {
            s.push(base + ((n - 1) % 26) as u8);
            n = (n - 1) / 26;
        }
        s.reverse();
        String::from_utf8(s).unwrap_or_default()
    };
    match fmt.to_ascii_lowercase().as_str() {
        "lowerletter" => format!("{})", letter(b'a')),
        "upperletter" => format!("{}.", letter(b'A')),
        "lowerroman" => format!("{}.", roman(k)),
        "upperroman" => format!("{}.", roman(k).to_uppercase()),
        _ => format!("{k}."),
    }
}

fn docx(b: &mut Build, bytes: &[u8]) -> Result<String, Error> {
    let mut z = open_zip(bytes, "Word (.docx)")?;
    let xml = zip_text(&mut z, "word/document.xml").ok_or_else(|| {
        Error::User(
            "This isn't a Word (.docx) file. Old .doc files need saving as .docx first.".into(),
        )
    })?;
    let rel = rels(&mut z, "word/document.xml");
    // Numbered lists: numId → ilvl → format, from numbering.xml.
    let mut numfmt: HashMap<(String, String), String> = HashMap::new();
    if let Some(nx) = zip_text(&mut z, "word/numbering.xml") {
        let mut abs: HashMap<String, HashMap<String, String>> = HashMap::new();
        let (mut cur_abs, mut cur_lvl) = (String::new(), String::new());
        let mut num_to_abs = Vec::new();
        let mut cur_num = String::new();
        for t in tokens(&nx) {
            if let Tok::Open(n, a, _) = t {
                match local(&n) {
                    "abstractnum" => cur_abs = attr(&a, "w:abstractnumid").unwrap_or("").into(),
                    "lvl" => cur_lvl = attr(&a, "w:ilvl").unwrap_or("0").into(),
                    "numfmt" => {
                        abs.entry(cur_abs.clone()).or_default().insert(
                            cur_lvl.clone(),
                            attr(&a, "w:val").unwrap_or("bullet").into(),
                        );
                    }
                    "num" => cur_num = attr(&a, "w:numid").unwrap_or("").into(),
                    "abstractnumid" => num_to_abs
                        .push((cur_num.clone(), attr(&a, "w:val").unwrap_or("").to_string())),
                    _ => {}
                }
            }
        }
        for (num, a) in num_to_abs {
            for (lvl, f) in abs.get(&a).cloned().unwrap_or_default() {
                numfmt.insert((num.clone(), lvl), f);
            }
        }
    }
    // Styles that number their paragraphs themselves (List Bullet, List Number): style → numId.
    let mut style_num: HashMap<String, String> = HashMap::new();
    if let Some(sx) = zip_text(&mut z, "word/styles.xml") {
        let mut cur = String::new();
        for t in tokens(&sx) {
            match t {
                Tok::Open(n, a, _) if n == "w:style" => {
                    cur = attr(&a, "w:styleid").unwrap_or("").to_ascii_lowercase()
                }
                Tok::Open(n, a, _) if n == "w:numid" && !cur.is_empty() => {
                    style_num.insert(cur.clone(), attr(&a, "w:val").unwrap_or("").to_string());
                }
                _ => {}
            }
        }
    }
    let mut counters: HashMap<(String, String), usize> = HashMap::new();
    let mut title = String::new();

    // Paragraph state.
    let (mut text, mut style, mut num, mut lvl) = (
        String::new(),
        String::new(),
        String::new(),
        String::from("0"),
    );
    let (mut runs, mut bold_runs) = (0, 0);
    let mut run_bold = false;
    let mut in_t = false;
    let mut pics: Vec<(String, f32)> = Vec::new();
    // Tables: rows of cells; nested tables are read into their cell as text.
    let mut tables: Vec<Vec<Vec<String>>> = Vec::new();
    let mut cell_depth = 0;
    let mut in_rpr = false;
    let mut extent = 0.0f32;
    let mut page_break = false;
    // Each open cell's span: a cell merged across columns (gridSpan) holds their places.
    let mut spans: Vec<usize> = Vec::new();
    // Word keeps a second copy of text boxes and shapes for old readers (mc:Fallback).
    let mut fallback = 0;

    for t in tokens(&xml) {
        match &t {
            Tok::Open(n, _, false) if n == "mc:fallback" => {
                fallback += 1;
                continue;
            }
            Tok::Close(n) if n == "mc:fallback" => {
                fallback -= 1;
                continue;
            }
            _ if fallback > 0 => continue,
            _ => {}
        }
        match t {
            Tok::Open(n, a, selfc) => match n.as_str() {
                "w:p" => {
                    text.clear();
                    style.clear();
                    num.clear();
                    lvl = "0".into();
                    runs = 0;
                    bold_runs = 0;
                    pics.clear();
                    page_break = false;
                }
                "w:pstyle" => style = attr(&a, "w:val").unwrap_or("").to_ascii_lowercase(),
                "w:numid" => num = attr(&a, "w:val").unwrap_or("").into(),
                "w:ilvl" => lvl = attr(&a, "w:val").unwrap_or("0").into(),
                "w:r" => run_bold = false,
                "w:rpr" if !selfc => in_rpr = true,
                "w:b" if in_rpr => {
                    run_bold = attr(&a, "w:val").is_none_or(|v| v != "0" && v != "false")
                }
                "w:t" if !selfc => in_t = true,
                "w:tab" if !in_rpr => text.push('\t'),
                "w:br" | "w:cr" => {
                    if attr(&a, "w:type") == Some("page") {
                        page_break = true;
                    } else {
                        text.push('\n');
                    }
                }
                "wp:extent" => {
                    extent = attr(&a, "cx")
                        .and_then(|v| v.parse::<f32>().ok())
                        .unwrap_or(0.0)
                        / 36000.0
                }
                "a:blip" => {
                    if let Some(id) = attr(&a, "r:embed") {
                        pics.push((id.to_string(), extent));
                    }
                }
                "w:tbl" => tables.push(vec![]),
                "w:tr" => {
                    if let Some(tb) = tables.last_mut() {
                        tb.push(vec![]);
                    }
                }
                "w:gridspan" => {
                    if let Some(s) = spans.last_mut() {
                        *s = attr(&a, "w:val")
                            .and_then(|v| v.parse().ok())
                            .unwrap_or(1)
                            .clamp(1, 63);
                    }
                }
                "w:tc" => {
                    cell_depth += 1;
                    spans.push(1);
                    if let Some(row) = tables.last_mut().and_then(|t| t.last_mut()) {
                        row.push(String::new());
                    }
                }
                _ => {}
            },
            Tok::Text(s) if in_t => {
                text.push_str(&s);
                runs += 1;
                bold_runs += usize::from(run_bold);
            }
            Tok::Close(n) => match n.as_str() {
                "w:t" => in_t = false,
                "w:rpr" => in_rpr = false,
                "w:p" => {
                    // Taken, not copied: a text box is a paragraph inside a paragraph, and
                    // the outer one must not print the box's text a second time.
                    let text = std::mem::take(&mut text);
                    let (runs, bold_runs) =
                        (std::mem::take(&mut runs), std::mem::take(&mut bold_runs));
                    if page_break && tables.is_empty() {
                        b.brk();
                    }
                    if let Some(row) = tables
                        .last_mut()
                        .and_then(|t| t.last_mut())
                        .filter(|_| cell_depth > 0)
                    {
                        if let Some(c) = row.last_mut() {
                            if !c.is_empty() && !text.is_empty() {
                                c.push('\n');
                            }
                            c.push_str(&text);
                        }
                        continue;
                    }
                    let heading = if style == "title" {
                        Some(1)
                    } else if let Some(h) = style.strip_prefix("heading") {
                        h.trim().parse::<usize>().ok().map(|h| (h + 1).min(6))
                    } else if style == "subtitle" {
                        Some(3)
                    } else {
                        None
                    };
                    if style == "title" && title.is_empty() {
                        title = text.trim().to_string();
                    }
                    if num.is_empty()
                        && let Some(n) = style_num.get(&style)
                    {
                        num = n.clone();
                    }
                    if let Some(h) = heading {
                        b.heading(h, text.trim());
                    } else if !num.is_empty() && num != "0" {
                        let key = (num.clone(), lvl.clone());
                        let fmt = numfmt.get(&key).map(String::as_str).unwrap_or("bullet");
                        let mark = if fmt == "bullet" || fmt == "none" {
                            "•".to_string()
                        } else {
                            // A new entry at this level starts its sub-levels over.
                            let depth: usize = lvl.parse().unwrap_or(0);
                            counters.retain(|(n, l), _| {
                                *n != num || l.parse::<usize>().unwrap_or(0) <= depth
                            });
                            let k = counters.entry(key).or_insert(0);
                            *k += 1;
                            number_mark(fmt, *k)
                        };
                        b.item(lvl.parse().unwrap_or(0), &mark, &text);
                    } else if runs > 0 && bold_runs == runs && text.chars().count() < 120 {
                        b.text(&text, b.size, true, "");
                    } else {
                        b.para(&text);
                    }
                    for (id, w) in pics.drain(..) {
                        if let Some(p) = rel.get(&id).and_then(|p| zip_read(&mut z, p)) {
                            b.picture(&p, w);
                        }
                    }
                }
                "w:tc" => {
                    cell_depth -= 1;
                    let extra = spans.pop().unwrap_or(1) - 1;
                    if let Some(row) = tables.last_mut().and_then(|t| t.last_mut()) {
                        row.extend(std::iter::repeat_n(String::new(), extra));
                    }
                }
                "w:tbl" => {
                    if let Some(rows) = tables.pop() {
                        match tables
                            .last_mut()
                            .and_then(|t| t.last_mut())
                            .and_then(|r| r.last_mut())
                        {
                            Some(outer) => outer.push_str(
                                &rows
                                    .iter()
                                    .map(|r| r.join(" | "))
                                    .collect::<Vec<_>>()
                                    .join("\n"),
                            ),
                            None => b.table(rows, true),
                        }
                    }
                }
                _ => {}
            },
            _ => {}
        }
    }
    Ok(title)
}

// ---------- PowerPoint ----------

/// The slides in order, and the slide size in mm.
fn pptx(b: &mut Build, bytes: &[u8]) -> Result<(f32, f32), Error> {
    let mut z = open_zip(bytes, "PowerPoint (.pptx)")?;
    let pres = zip_text(&mut z, "ppt/presentation.xml").ok_or_else(|| {
        Error::User(
            "This isn't a PowerPoint (.pptx) file. Old .ppt files need saving as .pptx first."
                .into(),
        )
    })?;
    let rel = rels(&mut z, "ppt/presentation.xml");
    let mut size = (254.0, 142.875);
    let mut order = Vec::new();
    for t in tokens(&pres) {
        if let Tok::Open(n, a, _) = t {
            match local(&n) {
                "sldsz" => {
                    let emu = |k| {
                        attr(&a, k)
                            .and_then(|v| v.parse::<f32>().ok())
                            .map(|v| v / 36000.0)
                    };
                    if let (Some(w), Some(h)) = (emu("cx"), emu("cy")) {
                        size = (w, h);
                    }
                }
                "sldid" => {
                    if let Some(p) = attr(&a, "r:id").and_then(|id| rel.get(id)) {
                        order.push(p.clone());
                    }
                }
                _ => {}
            }
        }
    }
    if order.is_empty() {
        return user("This presentation has no slides.");
    }
    b.size = (size.1 / 142.875 * 14.0).clamp(10.0, 20.0);
    for path in order {
        let Some(x) = zip_text(&mut z, &path) else {
            continue;
        };
        let srel = rels(&mut z, &path);
        b.brk();
        let mut ph = String::new();
        let mut para = String::new();
        let mut lvl = 0usize;
        let mut bullet = true;
        let mut in_t = false;
        let mut in_body = false;
        let mut rows: Vec<Vec<String>> = Vec::new();
        let mut in_tbl = false;
        let mut cell = String::new();
        let mut title_done = false;
        for t in tokens(&x) {
            match t {
                Tok::Open(n, a, selfc) => match n.as_str() {
                    "p:sp" => {
                        ph.clear();
                    }
                    "p:ph" => ph = attr(&a, "type").unwrap_or("body").to_string(),
                    "p:txbody" | "a:txbody" => in_body = true,
                    "a:p" => {
                        para.clear();
                        lvl = 0;
                        // Body placeholders are bulleted; free text boxes aren't.
                        bullet = ph == "body" || ph == "obj";
                    }
                    "a:ppr" => {
                        lvl = attr(&a, "lvl").and_then(|v| v.parse().ok()).unwrap_or(0);
                    }
                    "a:buchar" | "a:buautonum" => bullet = true,
                    "a:bunone" => bullet = false,
                    "a:t" if !selfc => in_t = true,
                    "a:br" => para.push('\n'),
                    "a:tbl" => {
                        in_tbl = true;
                        rows.clear();
                    }
                    "a:tr" => rows.push(vec![]),
                    "a:tc" => cell.clear(),
                    "a:blip" => {
                        if let Some(p) = attr(&a, "r:embed")
                            .and_then(|id| srel.get(id))
                            .and_then(|p| zip_read(&mut z, p))
                        {
                            b.picture(&p, (size.0 * 0.6).min(160.0));
                        }
                    }
                    _ => {}
                },
                Tok::Text(s) if in_t => {
                    if in_tbl {
                        cell.push_str(&s);
                    } else {
                        para.push_str(&s);
                    }
                }
                Tok::Close(n) => match n.as_str() {
                    "a:t" => in_t = false,
                    "p:txbody" | "a:txbody" => in_body = false,
                    "a:p" if in_tbl => cell.push(' '),
                    "a:p" if in_body => {
                        let p = para.trim();
                        if p.is_empty() {
                            continue;
                        }
                        if (ph == "title" || ph == "ctrtitle") && !title_done {
                            b.heading(if ph == "ctrtitle" { 1 } else { 2 }, p);
                        } else if ph == "subtitle" {
                            b.text(p, b.size * 1.1, false, "#555555");
                        } else if bullet {
                            b.item(lvl, "•", p);
                        } else {
                            b.para(p);
                        }
                    }
                    "p:sp" if ph == "title" || ph == "ctrtitle" => title_done = true,
                    "a:tc" => {
                        if let Some(r) = rows.last_mut() {
                            r.push(cell.trim().to_string());
                        }
                    }
                    "a:tbl" => {
                        in_tbl = false;
                        b.table(std::mem::take(&mut rows), true);
                    }
                    _ => {}
                },
                _ => {}
            }
        }
    }
    Ok(size)
}

// ---------- Excel ----------

fn col_index(r: &str) -> usize {
    let mut n = 0usize;
    for c in r.chars().take_while(|c| c.is_ascii_alphabetic()) {
        n = n * 26 + (c.to_ascii_uppercase() as usize - 'A' as usize + 1);
    }
    n.saturating_sub(1)
}

/// An Excel day number as a date (1900 system).
fn excel_date(v: f64) -> String {
    let days = v.floor() as i64 - 25569; // to 1970-01-01
    let (y, m, d) = crate::exifdate::civil(days);
    let secs = ((v - v.floor()) * 86400.0).round() as i64;
    if secs > 0 {
        format!(
            "{y:04}-{m:02}-{d:02} {:02}:{:02}",
            secs / 3600,
            secs / 60 % 60
        )
    } else {
        format!("{y:04}-{m:02}-{d:02}")
    }
}

fn number(v: &str) -> String {
    match v.parse::<f64>() {
        Ok(f) if f.fract() == 0.0 && f.abs() < 1e15 => format!("{}", f as i64),
        Ok(f) => {
            let s = format!("{:.10}", f);
            s.trim_end_matches('0').trim_end_matches('.').to_string()
        }
        Err(_) => v.to_string(),
    }
}

fn xlsx(b: &mut Build, bytes: &[u8]) -> Result<usize, Error> {
    let mut z = open_zip(bytes, "Excel (.xlsx)")?;
    let wb = zip_text(&mut z, "xl/workbook.xml").ok_or_else(|| {
        Error::User(
            "This isn't an Excel (.xlsx) file. Old .xls files need saving as .xlsx first.".into(),
        )
    })?;
    let rel = rels(&mut z, "xl/workbook.xml");
    let mut sheets = Vec::new();
    for t in tokens(&wb) {
        if let Tok::Open(n, a, _) = t
            && local(&n) == "sheet"
            && attr(&a, "state").is_none_or(|s| s == "visible")
            && let Some(p) = attr(&a, "r:id").and_then(|id| rel.get(id))
        {
            sheets.push((attr(&a, "name").unwrap_or("Sheet").to_string(), p.clone()));
        }
    }
    let mut shared = Vec::new();
    if let Some(ss) = zip_text(&mut z, "xl/sharedStrings.xml") {
        let (mut cur, mut in_t, mut in_rph) = (String::new(), false, false);
        for t in tokens(&ss) {
            match t {
                Tok::Open(n, _, false) if n == "t" => in_t = true,
                Tok::Open(n, _, false) if n == "rph" => in_rph = true,
                Tok::Close(n) if n == "rph" => in_rph = false,
                Tok::Text(s) if in_t && !in_rph => cur.push_str(&s),
                Tok::Close(n) if n == "t" => in_t = false,
                Tok::Close(n) if n == "si" => shared.push(std::mem::take(&mut cur)),
                _ => {}
            }
        }
    }
    // Styles whose number format is a date.
    let mut date_style = Vec::new();
    if let Some(st) = zip_text(&mut z, "xl/styles.xml") {
        let mut custom = HashMap::new();
        let mut in_xfs = false;
        for t in tokens(&st) {
            match t {
                Tok::Open(n, a, _) if n == "numfmt" => {
                    let code = attr(&a, "formatcode").unwrap_or("").to_ascii_lowercase();
                    let code: String = code.split('"').step_by(2).collect();
                    let dated = (code.contains('d') || code.contains('y')) && !code.contains('#')
                        || code.contains("h:mm");
                    custom.insert(attr(&a, "numfmtid").unwrap_or("").to_string(), dated);
                }
                Tok::Open(n, _, false) if n == "cellxfs" => in_xfs = true,
                Tok::Close(n) if n == "cellxfs" => in_xfs = false,
                Tok::Open(n, a, _) if n == "xf" && in_xfs => {
                    let id = attr(&a, "numfmtid").unwrap_or("0");
                    let k: u32 = id.parse().unwrap_or(0);
                    date_style.push(
                        (14..=22).contains(&k)
                            || (45..=47).contains(&k)
                            || custom.get(id).copied().unwrap_or(false),
                    );
                }
                _ => {}
            }
        }
    }
    let mut count = 0;
    for (name, path) in sheets {
        let Some(x) = zip_text(&mut z, &path) else {
            continue;
        };
        let mut grid: Vec<Vec<String>> = Vec::new();
        let (mut r, mut c, mut kind, mut style) = (0usize, 0usize, String::new(), 0usize);
        let mut val = String::new();
        let mut in_v = false;
        let mut next_r = 0usize;
        for t in tokens(&x) {
            match t {
                Tok::Open(n, a, _) if n == "row" => {
                    r = attr(&a, "r")
                        .and_then(|v| v.parse::<usize>().ok())
                        .map(|v| v - 1)
                        .unwrap_or(next_r);
                    next_r = r + 1;
                    c = 0;
                }
                Tok::Open(n, a, selfc) if n == "c" => {
                    c = attr(&a, "r").map(col_index).unwrap_or(c);
                    kind = attr(&a, "t").unwrap_or("n").to_string();
                    style = attr(&a, "s").and_then(|v| v.parse().ok()).unwrap_or(0);
                    val.clear();
                    if selfc {
                        c += 1;
                    }
                }
                Tok::Open(n, _, false) if n == "v" || n == "t" => in_v = true,
                Tok::Text(s) if in_v => val.push_str(&s),
                Tok::Close(n) if n == "v" || n == "t" => in_v = false,
                Tok::Close(n) if n == "c" => {
                    let shown = match kind.as_str() {
                        "s" => val
                            .trim()
                            .parse::<usize>()
                            .ok()
                            .and_then(|i| shared.get(i).cloned())
                            .unwrap_or_default(),
                        "b" => if val.trim() == "1" { "TRUE" } else { "FALSE" }.into(),
                        "str" | "inlineStr" | "e" => val.clone(),
                        _ if date_style.get(style).copied().unwrap_or(false) => {
                            val.trim().parse().map(excel_date).unwrap_or(val.clone())
                        }
                        _ => number(val.trim()),
                    };
                    if !shown.is_empty() && r < 100_000 && c < 200 {
                        if grid.len() <= r {
                            grid.resize(r + 1, vec![]);
                        }
                        if grid[r].len() <= c {
                            grid[r].resize(c + 1, String::new());
                        }
                        grid[r][c] = shown;
                    }
                    c += 1;
                }
                _ => {}
            }
        }
        // Trim empty leading rows and columns.
        while grid.first().is_some_and(|r| r.iter().all(String::is_empty)) {
            grid.remove(0);
        }
        let first = grid
            .iter()
            .filter_map(|r| r.iter().position(|c| !c.is_empty()))
            .min()
            .unwrap_or(0);
        for row in &mut grid {
            row.drain(..first.min(row.len()));
        }
        if grid.iter().all(|r| r.iter().all(String::is_empty)) {
            continue;
        }
        if count > 0 {
            b.brk();
        }
        b.heading(2, &name);
        b.table(grid, true);
        count += 1;
    }
    if count == 0 {
        return user("This workbook's sheets are empty.");
    }
    Ok(count)
}

// ---------- the op ----------

/// What kind of document the bytes are, by name and content.
fn kind_of(name: &str, b: &[u8]) -> &'static str {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "md" | "markdown" | "mdown" | "mkd" => "md",
        "html" | "htm" | "xhtml" => "html",
        "epub" => "epub",
        "docx" | "docm" | "dotx" => "docx",
        "pptx" | "pptm" | "ppsx" | "potx" => "pptx",
        "xlsx" | "xlsm" | "xltx" => "xlsx",
        "txt" | "text" | "log" | "csv" | "tsv" | "json" | "xml" | "yaml" | "yml" | "ini"
        | "cfg" => "txt",
        _ if b.starts_with(b"PK") => "zip",
        _ => "txt",
    }
}

fn decode_text(b: &[u8]) -> String {
    if let Some(r) = b.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8_lossy(r).into_owned();
    }
    if b.starts_with(&[0xFF, 0xFE]) || b.starts_with(&[0xFE, 0xFF]) {
        let le = b[0] == 0xFF;
        let u: Vec<u16> = b[2..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|c| {
                if le {
                    u16::from_le_bytes(*c)
                } else {
                    u16::from_be_bytes(*c)
                }
            })
            .collect();
        return String::from_utf16_lossy(&u);
    }
    match std::str::from_utf8(b) {
        Ok(s) => s.to_string(),
        // Not UTF-8: read as Windows-1252/Latin-1, the usual older encoding.
        Err(_) => b.iter().map(|&c| c as char).collect(),
    }
}

pub fn each(op: &Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    if let Op::Book = op {
        return Ok(Out {
            files: vec![],
            text: Some(book(b)?),
        });
    }
    let Op::ToPdf {
        from,
        page,
        landscape,
        size,
        margin,
    } = op
    else {
        unreachable!("not an import")
    };
    let kind = if from.is_empty() || from == "auto" {
        kind_of(name, b)
    } else {
        from.as_str()
    };
    let mut build = Build::new();
    build.size = size.clamp(6.0, 24.0);
    let mut doc_page = page.clone();
    let mut land = *landscape;
    let mut title = String::new();
    let mut note = String::new();
    match kind {
        "txt" => {
            if b.contains(&0) && !b.starts_with(&[0xFF, 0xFE]) && !b.starts_with(&[0xFE, 0xFF]) {
                return user("This file isn't text.");
            }
            text_to_blocks(&mut build, &decode_text(b));
        }
        "md" => markdown(&mut build, &decode_text(b)),
        "html" => {
            let s = decode_text(b);
            title = html_title(&s);
            html(&mut build, &s, &mut |_| None);
        }
        "epub" => title = epub(&mut build, b)?,
        "chat" => title = opens::chat(&mut build, name, b)?,
        "docx" => title = docx(&mut build, b)?,
        "pptx" => {
            let (w, h) = pptx(&mut build, b)?;
            // page_size gives sizes upright; wide slides turn it.
            doc_page = format!("{:.1}x{:.1}", w.min(h), w.max(h));
            land = w > h;
            note = "Each slide is a page with its titles, points, tables and pictures in order; positions, shapes, themes and animations aren't kept.".into();
        }
        "xlsx" => {
            let n = xlsx(&mut build, b)?;
            note = format!(
                "{n} {} as tables; formulas show their last saved results, and charts aren't included.",
                if n == 1 { "sheet" } else { "sheets" }
            );
        }
        _ => {
            return user(
                "This file type can't be turned into a PDF here. Pick a text, Markdown, HTML, EPUB, Word, PowerPoint or Excel file.",
            );
        }
    }
    if build.blocks.is_empty() {
        return user("There's nothing in this file to put in a PDF.");
    }
    let doc = Doc {
        page: doc_page,
        landscape: land,
        margin_mm: if kind == "pptx" {
            12.0
        } else {
            margin.clamp(0.0, 60.0)
        },
        blocks: build.blocks,
        footer: String::new(),
        title: if title.is_empty() {
            crate::pdf::stem(name).to_string()
        } else {
            title
        },
        background: String::new(),
        border: String::new(),
    };
    let pdf = crate::doc::render(&doc)?;
    let mut text = note;
    if build.skipped > 0 {
        if !text.is_empty() {
            text.push(' ');
        }
        text.push_str(&format!(
            "{} {} couldn't be read and {} left out.",
            build.skipped,
            if build.skipped == 1 {
                "picture"
            } else {
                "pictures"
            },
            if build.skipped == 1 { "was" } else { "were" }
        ));
    }
    Ok(Out {
        files: vec![(pdf_name(name, ""), pdf, PDF)],
        text: (!text.is_empty()).then_some(text),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(b: &Build) -> Vec<String> {
        fn walk(bl: &[Block], out: &mut Vec<String>) {
            for x in bl {
                match x {
                    Block::Text { text, .. } => out.push(text.clone()),
                    Block::Row { cells, .. } => cells.iter().for_each(|c| walk(c, out)),
                    Block::Table { head, rows, .. } => {
                        out.push(head.join("|"));
                        rows.iter().for_each(|r| out.push(r.join("|")));
                    }
                    _ => {}
                }
            }
        }
        let mut v = Vec::new();
        walk(&b.blocks, &mut v);
        v
    }

    #[test]
    fn word_merged_cells_text_boxes_and_list_numbers() {
        let p = |t: &str| format!("<w:p><w:r><w:t>{t}</w:t></w:r></w:p>");
        let item = |num: &str, lvl: &str, t: &str| {
            format!(
                "<w:p><w:pPr><w:numPr><w:ilvl w:val=\"{lvl}\"/><w:numId w:val=\"{num}\"/></w:numPr></w:pPr><w:r><w:t>{t}</w:t></w:r></w:p>"
            )
        };
        let body = format!(
            "<w:document><w:body>\
             <w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val=\"2\"/></w:tcPr>{}</w:tc><w:tc>{}</w:tc></w:tr>\
             <w:tr><w:tc>{}</w:tc><w:tc>{}</w:tc><w:tc>{}</w:tc></w:tr></w:tbl>\
             <w:p><w:r><mc:AlternateContent><mc:Choice><w:drawing><w:txbxContent>{}</w:txbxContent></w:drawing></mc:Choice>\
             <mc:Fallback><w:pict><w:txbxContent>{}</w:txbxContent></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>\
             {}{}{}{}</w:body></w:document>",
            p("Name"),
            p("Total"),
            p("a"),
            p("b"),
            p("9"),
            p("In a box"),
            p("In a box"),
            item("1", "0", "First"),
            item("1", "1", "Sub one"),
            item("1", "0", "Second"),
            item("1", "1", "Sub again"),
        );
        let numbering = "<w:numbering><w:abstractNum w:abstractNumId=\"0\"><w:lvl w:ilvl=\"0\"><w:numFmt w:val=\"decimal\"/></w:lvl><w:lvl w:ilvl=\"1\"><w:numFmt w:val=\"lowerLetter\"/></w:lvl></w:abstractNum><w:num w:numId=\"1\"><w:abstractNumId w:val=\"0\"/></w:num></w:numbering>";
        let zip = crate::layout::zip_tree(&[
            ("word/document.xml".into(), body.into_bytes()),
            ("word/numbering.xml".into(), numbering.as_bytes().to_vec()),
        ])
        .unwrap();
        let mut b = Build::new();
        docx(&mut b, &zip).unwrap();
        let t = texts(&b);
        assert!(
            t.contains(&"Name||Total".to_string()),
            "the merged cell keeps its two columns: {t:?}"
        );
        assert!(t.contains(&"a|b|9".to_string()), "{t:?}");
        assert_eq!(
            t.iter().filter(|x| x.as_str() == "In a box").count(),
            1,
            "{t:?}"
        );
        let marks: Vec<&String> = t
            .iter()
            .filter(|x| x.ends_with('.') || x.ends_with(')'))
            .collect();
        assert_eq!(marks, ["1.", "a)", "2.", "a)"], "{t:?}");
        assert_eq!(number_mark("upperRoman", 14), "XIV.");
        assert_eq!(number_mark("lowerLetter", 28), "ab)");
    }

    #[test]
    fn markdown_and_html_read_into_blocks() {
        let mut b = Build::new();
        markdown(
            &mut b,
            "# Title\n\nSome **bold** and [a link](http://x) text\nwrapped.\n\n- one\n- two\n  1. inner\n\n| A | B |\n|---|--:|\n| x | 1,200 |\n\n```\ncode *here*\n```\n> quoted\n\nSetext\n---\n",
        );
        assert_eq!(
            texts(&b),
            [
                "Title",
                "Some \u{E001}bold\u{E001} and a link text wrapped.",
                "•",
                "one",
                "•",
                "two",
                "1.",
                "inner",
                "A|B",
                "x|1,200",
                "code *here*",
                "quoted",
                "Setext"
            ]
        );
        let mut b = Build::new();
        html(
            &mut b,
            "<html><head><title>T</title><style>p{}</style></head><body><h2>Head &amp; more</h2><p>Para <b>one</b><br>line two</p><ol><li>first</li><li>second</li></ol><table><tr><th>K</th><th>V</th></tr><tr><td>a</td><td>2</td></tr></table><script>x<y</script></body></html>",
            &mut |_| None,
        );
        assert_eq!(
            texts(&b),
            [
                "Head & more",
                "Para one\nline two",
                "1.",
                "first",
                "2.",
                "second",
                "K|V",
                "a|2"
            ]
        );
        assert_eq!(unescape("&lt;a&#65;&#x42;&bogus;&"), "<aAB&bogus;&");
        assert_eq!(
            join("OEBPS/text/ch1.xhtml", "../images/a%20b.png"),
            "OEBPS/images/a b.png"
        );
        assert_eq!(excel_date(45000.5), "2023-03-15 12:00");
        assert_eq!(col_index("AB12"), 27);
    }
}
