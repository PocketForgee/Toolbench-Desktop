//! PDF conversions that rewrite pictures and colours (grayscale, compress), and PDF out to Office:
//! tables to CSV and Excel, text and pictures to Word, pages to PowerPoint slides.
//! The Office files are written here as plain OOXML parts in a ZIP.

use std::fmt::Write as _;
use std::io::Cursor;

use image::{DynamicImage, GenericImageView};
use lopdf::content::{Content, Operation};
use lopdf::{Document, Object, ObjectId, Stream, dictionary};

use crate::Error;
use crate::image::Format;
use crate::pdf::{Out, Part, lo, load, page_box, pdf_name, stem, user};
use crate::pdfx::{Block, Placed, add_resource, esc, group, read_blocks};

const PDF: &str = "application/pdf";

fn num(o: &Object) -> Option<f32> {
    o.as_float()
        .ok()
        .or_else(|| o.as_i64().ok().map(|i| i as f32))
}

fn lum(r: f32, g: f32, b: f32) -> f32 {
    (0.299 * r + 0.587 * g + 0.114 * b).clamp(0.0, 1.0)
}

/// rg/RG/k/K become g/G of the same lightness.
fn gray_ops(ops: &mut [Operation]) -> bool {
    let mut changed = false;
    for op in ops.iter_mut() {
        let v: Vec<f32> = op.operands.iter().filter_map(num).collect();
        let to = match (op.operator.as_str(), v.len()) {
            ("rg", 3) => Some(("g", lum(v[0], v[1], v[2]))),
            ("RG", 3) => Some(("G", lum(v[0], v[1], v[2]))),
            ("k", 4) | ("K", 4) => {
                let w = 1.0 - v[3];
                let l = lum((1.0 - v[0]) * w, (1.0 - v[1]) * w, (1.0 - v[2]) * w);
                Some((if op.operator == "k" { "g" } else { "G" }, l))
            }
            _ => None,
        };
        if let Some((o, l)) = to {
            *op = Operation::new(
                o,
                vec![Object::Real(((l * 1000.0).round() / 1000.0) as f64)],
            );
            changed = true;
        }
    }
    changed
}

fn filter_is(s: &Stream, name: &[u8]) -> bool {
    match s.dict.get(b"Filter") {
        Ok(Object::Name(n)) => n == name,
        Ok(Object::Array(a)) => a.len() == 1 && a[0].as_name().ok() == Some(name),
        _ => false,
    }
}

/// Colour components of an image's colour space: 1 gray, 3 RGB, 4 CMYK, 0 anything else.
fn comps(d: &Document, s: &Stream) -> usize {
    let cs = match s.dict.get(b"ColorSpace") {
        Ok(Object::Reference(r)) => d.get_object(*r).ok(),
        Ok(o) => Some(o),
        _ => None,
    };
    match cs {
        Some(Object::Name(n)) => match n.as_slice() {
            b"DeviceGray" | b"CalGray" => 1,
            b"DeviceRGB" | b"CalRGB" => 3,
            b"DeviceCMYK" => 4,
            _ => 0,
        },
        Some(Object::Array(a)) if a.first().and_then(|o| o.as_name().ok()) == Some(b"ICCBased") => {
            a.get(1)
                .and_then(|o| o.as_reference().ok())
                .and_then(|r| d.get_object(r).ok())
                .and_then(|o| o.as_stream().ok())
                .and_then(|st| st.dict.get(b"N").ok().and_then(|n| n.as_i64().ok()))
                .unwrap_or(0) as usize
        }
        _ => 0,
    }
}

/// An 8-bit gray or RGB image we can decode and write back: its pixels.
fn picture(d: &Document, id: ObjectId) -> Option<DynamicImage> {
    let s = d.get_object(id).ok()?.as_stream().ok()?;
    let dict = &s.dict;
    if dict.get(b"Subtype").ok()?.as_name().ok()? != b"Image"
        || dict
            .get(b"ImageMask")
            .and_then(Object::as_bool)
            .unwrap_or(false)
        || dict.get(b"Decode").is_ok()
        || dict.get(b"BitsPerComponent").ok()?.as_i64().ok()? != 8
    {
        return None;
    }
    let n = comps(d, s);
    let (w, h) = (
        dict.get(b"Width").ok()?.as_i64().ok()? as u32,
        dict.get(b"Height").ok()?.as_i64().ok()? as u32,
    );
    if filter_is(s, b"DCTDecode") && (n == 1 || n == 3) {
        let img = image::load_from_memory_with_format(&s.content, image::ImageFormat::Jpeg).ok()?;
        return Some(if n == 1 {
            DynamicImage::ImageLuma8(img.to_luma8())
        } else {
            DynamicImage::ImageRgb8(img.to_rgb8())
        });
    }
    if filter_is(s, b"FlateDecode") && (n == 1 || n == 3) {
        let raw = s.decompressed_content().ok()?;
        if raw.len() < (w * h) as usize * n {
            return None;
        }
        let raw = raw[..(w * h) as usize * n].to_vec();
        return if n == 1 {
            image::GrayImage::from_raw(w, h, raw).map(DynamicImage::ImageLuma8)
        } else {
            image::RgbImage::from_raw(w, h, raw).map(DynamicImage::ImageRgb8)
        };
    }
    None
}

fn jpeg(img: &DynamicImage, q: u8) -> Result<Vec<u8>, Error> {
    if let DynamicImage::ImageLuma8(g) = img {
        let mut v = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut v, q)
            .encode_image(g)
            .map_err(|e| Error::Engine(e.to_string()))?;
        return Ok(v);
    }
    crate::image::encode_rgba(&img.to_rgba8(), Format::Jpg, q, "#ffffff")
}

/// Puts JPEG bytes in place of an image's data.
fn set_jpeg(
    d: &mut Document,
    id: ObjectId,
    bytes: Vec<u8>,
    w: u32,
    h: u32,
    gray: bool,
) -> Result<(), Error> {
    let s = d
        .get_object_mut(id)
        .map_err(lo)?
        .as_stream_mut()
        .map_err(lo)?;
    s.dict.set("Filter", "DCTDecode");
    s.dict.remove(b"DecodeParms");
    s.dict.set("Width", w as i64);
    s.dict.set("Height", h as i64);
    if gray {
        s.dict.set("ColorSpace", "DeviceGray");
    }
    s.set_content(bytes);
    Ok(())
}

fn image_ids(d: &Document) -> Vec<ObjectId> {
    d.objects
        .iter()
        .filter(|(_, o)| {
            o.as_stream().ok().is_some_and(|s| {
                s.dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Image")
            })
        })
        .map(|(id, _)| *id)
        .collect()
}

/// Every colour to gray: drawing colours rewritten, pictures re-encoded in gray, and a Saturation
/// layer over each page for what's left (shadings, ICC colours).
fn grayscale(d: &mut Document) -> Result<(usize, usize), Error> {
    let (_, pages) = crate::pdf::flatten(d)?;
    // Content streams: the pages' own and every form XObject.
    let mut streams: Vec<ObjectId> = Vec::new();
    for &p in &pages {
        match d.get_dictionary(p).map_err(lo)?.get(b"Contents") {
            Ok(Object::Reference(r)) => streams.push(*r),
            Ok(Object::Array(a)) => streams.extend(a.iter().filter_map(|o| o.as_reference().ok())),
            _ => {}
        }
    }
    streams.extend(d.objects.iter().filter_map(|(id, o)| {
        let s = o.as_stream().ok()?;
        (s.dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Form")).then_some(*id)
    }));
    let mut drawn = 0;
    for id in streams {
        let Ok(s) = d.get_object(id).and_then(Object::as_stream) else {
            continue;
        };
        let Ok(data) = s
            .decompressed_content()
            .or_else(|_| Ok::<_, lopdf::Error>(s.content.clone()))
        else {
            continue;
        };
        let Ok(mut c) = Content::decode(&data) else {
            continue;
        };
        if gray_ops(&mut c.operations)
            && let Ok(bytes) = c.encode()
        {
            let s = d
                .get_object_mut(id)
                .map_err(lo)?
                .as_stream_mut()
                .map_err(lo)?;
            s.dict.remove(b"Filter");
            s.dict.remove(b"DecodeParms");
            s.set_content(bytes);
            let _ = s.compress();
            drawn += 1;
        }
    }
    let mut pics = 0;
    for id in image_ids(d) {
        if let Some(img) = picture(d, id)
            && !matches!(img, DynamicImage::ImageLuma8(_))
        {
            let g = DynamicImage::ImageLuma8(img.to_luma8());
            let (w, h) = g.dimensions();
            set_jpeg(d, id, jpeg(&g, 88)?, w, h, true)?;
            pics += 1;
        }
    }
    for p in pages {
        let b = page_box(d, p);
        add_resource(
            d,
            p,
            "ExtGState",
            "UtkGray",
            dictionary! { "Type" => "ExtGState", "BM" => "Saturation" }.into(),
        )?;
        let r = format!("{} {} {} {} re", b[0], b[1], b[2] - b[0], b[3] - b[1]);
        crate::pdf::wrap_content(
            d,
            p,
            &format!("q 1 g {r} f Q q\n"),
            &format!("\nQ q /UtkGray gs 0.5 g {r} f Q\n"),
        )?;
    }
    Ok((drawn, pics))
}

/// Saves with object streams: the dictionaries packed and compressed together.
fn save_small(d: &mut Document) -> Result<Vec<u8>, Error> {
    d.prune_objects();
    d.compress();
    let mut v = Vec::new();
    d.save_modern(&mut v)
        .map_err(|e| Error::Engine(format!("PDF: {e}")))?;
    Ok(v)
}

fn compress(d: &mut Document, level: &str) -> Result<usize, Error> {
    let (q, max) = match level {
        "light" => (85, 2400),
        "strong" => (50, 1200),
        _ => (70, 1700),
    };
    let mut done = 0;
    for id in image_ids(d) {
        let Some(img) = picture(d, id) else { continue };
        let old = d
            .get_object(id)
            .ok()
            .and_then(|o| o.as_stream().ok())
            .map(|s| s.content.len())
            .unwrap_or(0);
        let (w, h) = img.dimensions();
        let img = if w.max(h) > max {
            let (nw, nh) = crate::image::fit(w, h, max);
            img.resize_exact(nw, nh, image::imageops::FilterType::Lanczos3)
        } else {
            img
        };
        let gray = matches!(img, DynamicImage::ImageLuma8(_));
        let bytes = jpeg(&img, q)?;
        if bytes.len() * 10 < old * 9 {
            let (w, h) = img.dimensions();
            set_jpeg(d, id, bytes, w, h, gray)?;
            done += 1;
        }
    }
    Ok(done)
}

// ---------- tables ----------

fn tables(b: &[u8]) -> Result<Vec<Vec<Vec<String>>>, Error> {
    let t: Vec<Vec<Vec<String>>> = read_blocks(b)?
        .into_iter()
        .filter_map(|x| {
            if let Block::Table(r, _) = x {
                // Spreadsheets and CSV take plain text: no bold marks.
                Some(
                    r.into_iter()
                        .map(|row| row.iter().map(|c| crate::pdfx::plain(c)).collect())
                        .collect(),
                )
            } else {
                None
            }
        })
        .collect();
    if t.is_empty() {
        return user("No tables found: tables need two or more rows with columns lined up.");
    }
    Ok(t)
}

fn csv_cell(s: &str) -> String {
    // A semicolon is the separator where Excel's list separator is ";" (much of Europe).
    if s.contains([',', ';', '"', '\n', '\r']) {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

pub(crate) fn csv(rows: &[Vec<String>]) -> String {
    rows.iter()
        .map(|r| r.iter().map(|c| csv_cell(c)).collect::<Vec<_>>().join(","))
        .collect::<Vec<_>>()
        .join("\r\n")
        + "\r\n"
}

/// "1,200", "$4.50", "-3" as numbers; anything else stays text.
fn as_number(s: &str) -> Option<f64> {
    let t = s
        .trim()
        .trim_start_matches(['$', '€', '£', '₹'])
        .replace(',', "");
    if t.is_empty()
        || !t
            .chars()
            .all(|c| c.is_ascii_digit() || c == '.' || c == '-')
        || t.matches('.').count() > 1
    {
        return None;
    }
    t.parse().ok()
}

fn col(mut i: usize) -> String {
    let mut s = String::new();
    loop {
        s.insert(0, (b'A' + (i % 26) as u8) as char);
        if i < 26 {
            return s;
        }
        i = i / 26 - 1;
    }
}

const XML: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n";
const REL: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL: &str = "http://schemas.openxmlformats.org/package/2006/relationships";

fn rels(items: &[(String, &str, String)]) -> Vec<u8> {
    let mut s = format!("{XML}<Relationships xmlns=\"{PKG_REL}\">");
    for (id, kind, target) in items {
        let _ = write!(
            s,
            "<Relationship Id=\"{id}\" Type=\"{REL}/{kind}\" Target=\"{target}\"/>"
        );
    }
    s.push_str("</Relationships>");
    s.into_bytes()
}

fn types(defaults: &[(&str, &str)], overrides: &[(String, &str)]) -> Vec<u8> {
    let mut s = format!(
        "{XML}<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/>"
    );
    for (e, t) in defaults {
        let _ = write!(s, "<Default Extension=\"{e}\" ContentType=\"{t}\"/>");
    }
    for (p, t) in overrides {
        let _ = write!(s, "<Override PartName=\"{p}\" ContentType=\"{t}\"/>");
    }
    s.push_str("</Types>");
    s.into_bytes()
}

/// A workbook with one sheet per table; the first row bold, numbers as numbers.
pub(crate) fn xlsx(sheets: &[(String, Vec<Vec<String>>)]) -> Result<Vec<u8>, Error> {
    let mut files = vec![];
    let mut over = vec![
        (
            "/xl/workbook.xml".to_string(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
        ),
        (
            "/xl/styles.xml".to_string(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml",
        ),
    ];
    let mut book = format!(
        "{XML}<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"{REL}\"><sheets>"
    );
    let mut wrels = vec![("rIdS".to_string(), "styles", "styles.xml".to_string())];
    for (k, (name, rows)) in sheets.iter().enumerate() {
        let n = k + 1;
        let _ = write!(
            book,
            "<sheet name=\"{}\" sheetId=\"{n}\" r:id=\"rId{n}\"/>",
            esc(name)
        );
        wrels.push((
            format!("rId{n}"),
            "worksheet",
            format!("worksheets/sheet{n}.xml"),
        ));
        over.push((
            format!("/xl/worksheets/sheet{n}.xml"),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml",
        ));
        let mut s = format!(
            "{XML}<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>"
        );
        for (ri, r) in rows.iter().enumerate() {
            let _ = write!(s, "<row r=\"{}\">", ri + 1);
            for (ci, c) in r.iter().enumerate() {
                let at = format!("{}{}", col(ci), ri + 1);
                let style = if ri == 0 { " s=\"1\"" } else { "" };
                match as_number(c).filter(|_| ri > 0) {
                    Some(v) => {
                        let _ = write!(s, "<c r=\"{at}\"{style}><v>{v}</v></c>");
                    }
                    None if c.is_empty() => {}
                    None => {
                        let _ = write!(
                            s,
                            "<c r=\"{at}\" t=\"inlineStr\"{style}><is><t xml:space=\"preserve\">{}</t></is></c>",
                            esc(c)
                        );
                    }
                }
            }
            s.push_str("</row>");
        }
        s.push_str("</sheetData></worksheet>");
        files.push((format!("xl/worksheets/sheet{n}.xml"), s.into_bytes()));
    }
    book.push_str("</sheets></workbook>");
    files.push(("[Content_Types].xml".into(), types(&[], &over)));
    files.push((
        "_rels/.rels".into(),
        rels(&[("rId1".into(), "officeDocument", "xl/workbook.xml".into())]),
    ));
    files.push(("xl/workbook.xml".into(), book.into_bytes()));
    files.push(("xl/_rels/workbook.xml.rels".into(), rels(&wrels)));
    files.push((
        "xl/styles.xml".into(),
        format!("{XML}<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><fonts count=\"2\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font></fonts><fills count=\"2\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill></fills><borders count=\"1\"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"2\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/><xf numFmtId=\"0\" fontId=\"1\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/></cellXfs><cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>").into_bytes(),
    ));
    crate::layout::zip_tree(&files)
}

// ---------- Word ----------

const EMU_PX: u64 = 9525;

/// Text as Word runs, bold where the PDF set it bold.
fn run_text(t: &str) -> String {
    crate::pdfx::runs(t)
        .into_iter()
        .map(|(t, b)| {
            format!(
                "<w:r>{}<w:t xml:space=\"preserve\">{}</w:t></w:r>",
                if b { "<w:rPr><w:b/></w:rPr>" } else { "" },
                esc(t)
            )
        })
        .collect()
}

fn para(style: Option<&str>, extra: &str, t: &str) -> String {
    let st = style
        .map(|s| format!("<w:pStyle w:val=\"{s}\"/>"))
        .unwrap_or_default();
    format!("<w:p><w:pPr>{st}{extra}</w:pPr>{}</w:p>", run_text(t))
}

const EMU_PT: f32 = 12700.0;

/// A picture `cx` by `cy` EMU, shrunk to fit the text area (`tw` by `th` twips).
fn drawing(n: usize, rid: &str, cx: u64, cy: u64, tw: u64, th: u64) -> String {
    let (mut cx, mut cy) = (cx.max(1), cy.max(1));
    // 635 EMU to the twip.
    let (mw, mh) = (tw * 635, th * 635);
    if cx > mw {
        cy = cy * mw / cx;
        cx = mw;
    }
    if cy > mh {
        cx = cx * mh / cy;
        cy = mh;
    }
    format!(
        "<w:p><w:r><w:drawing><wp:inline distT=\"0\" distB=\"0\" distL=\"0\" distR=\"0\"><wp:extent cx=\"{cx}\" cy=\"{cy}\"/><wp:docPr id=\"{n}\" name=\"Picture {n}\"/><a:graphic xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\"><a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/picture\"><pic:pic xmlns:pic=\"http://schemas.openxmlformats.org/drawingml/2006/picture\"><pic:nvPicPr><pic:cNvPr id=\"{n}\" name=\"Picture {n}\"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed=\"{rid}\"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"{cx}\" cy=\"{cy}\"/></a:xfrm><a:prstGeom prst=\"rect\"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
    )
}

fn dims(b: &[u8]) -> Option<(u32, u32)> {
    image::ImageReader::new(Cursor::new(b))
        .with_guessed_format()
        .ok()?
        .into_dimensions()
        .ok()
}

/// Column widths in twips that share the text width by how much each column holds.
fn widths(rows: &[Vec<String>], tw: u64) -> Vec<u64> {
    let n = rows.iter().map(Vec::len).max().unwrap_or(1).max(1);
    let weight: Vec<u64> = (0..n)
        .map(|k| {
            rows.iter()
                .filter_map(|r| r.get(k))
                .map(|c| c.chars().count() as u64)
                .max()
                .unwrap_or(0)
                .clamp(4, 40)
        })
        .collect();
    let sum: u64 = weight.iter().sum();
    weight.iter().map(|w| tw * w / sum).collect()
}

fn table_xml(rows: &[Vec<String>], look: &crate::pdfx::Look, body: &mut String, tw: u64) {
    let n = rows.iter().map(Vec::len).max().unwrap_or(1);
    // Widths as drawn on the page, scaled to the text width; else by what the columns hold.
    let w: Vec<u64> = if look.widths.len() == n {
        let sum: f32 = look.widths.iter().sum::<f32>().max(1.0);
        let full = ((sum * 20.0) as u64).min(tw);
        look.widths
            .iter()
            .map(|x| (f64::from(*x / sum) * full as f64) as u64)
            .collect()
    } else {
        widths(rows, tw)
    };
    let line = "w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"999999\"";
    let total: u64 = w.iter().sum();
    let _ = write!(
        body,
        "<w:tbl><w:tblPr><w:tblW w:w=\"{total}\" w:type=\"dxa\"/><w:tblLayout w:type=\"fixed\"/><w:tblBorders>"
    );
    for side in ["top", "left", "bottom", "right", "insideH", "insideV"] {
        if look.fields {
            let _ = write!(body, "<w:{side} w:val=\"nil\"/>");
        } else {
            let _ = write!(body, "<w:{side} {line}/>");
        }
    }
    body.push_str("</w:tblBorders><w:tblCellMar><w:left w:w=\"85\" w:type=\"dxa\"/><w:right w:w=\"85\" w:type=\"dxa\"/></w:tblCellMar></w:tblPr><w:tblGrid>");
    for x in &w {
        let _ = write!(body, "<w:gridCol w:w=\"{x}\"/>");
    }
    body.push_str("</w:tblGrid>");
    // Rows left blank to fill in (all but a number or label) keep room to write.
    let blank = |r: &Vec<String>| r.len() > 1 && r[1..].iter().all(|c| c.is_empty());
    // A drawn table's first row is its header; a form's rows are all alike.
    let header = |ri: usize, r: &Vec<String>| ri == 0 && !look.fields && !blank(r);
    for (ri, r) in rows.iter().enumerate() {
        body.push_str(if header(ri, r) {
            "<w:tr><w:trPr><w:tblHeader/></w:trPr>"
        } else if blank(r) || look.fields {
            "<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val=\"440\" w:hRule=\"atLeast\"/></w:trPr>"
        } else {
            "<w:tr><w:trPr><w:cantSplit/></w:trPr>"
        });
        for (k, x) in w.iter().enumerate() {
            let c = r.get(k).map(String::as_str).unwrap_or("");
            let t = if header(ri, r) {
                format!(
                    "<w:r><w:rPr><w:b/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r>",
                    esc(&crate::pdfx::plain(c))
                )
            } else {
                run_text(c)
            };
            let mut pr = format!("<w:tcW w:w=\"{x}\" w:type=\"dxa\"/>");
            if look.fields && c.is_empty() {
                // A form's blank: a line to write on.
                let _ = write!(pr, "<w:tcBorders><w:bottom {line}/></w:tcBorders>");
            }
            if let Some(fill) = look.shade.as_ref().filter(|_| header(ri, r)) {
                let _ = write!(
                    pr,
                    "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"{fill}\"/>"
                );
            }
            pr.push_str("<w:vAlign w:val=\"bottom\"/>");
            let _ = write!(
                body,
                "<w:tc><w:tcPr>{pr}</w:tcPr><w:p><w:pPr><w:spacing w:before=\"40\" w:after=\"40\"/></w:pPr>{t}</w:p></w:tc>"
            );
        }
        body.push_str("</w:tr>");
    }
    body.push_str("</w:tbl><w:p><w:pPr><w:spacing w:after=\"0\"/></w:pPr></w:p>");
}

/// A .docx: the text's headings, paragraphs, lists and tables, with each picture where it
/// sits among the text, at its size on the page.
pub(crate) fn docx(
    blocks: &[Block],
    pictures: &[Vec<Placed>],
    sheet: &crate::pdfx::Sheet,
) -> Result<Vec<u8>, Error> {
    let tw_ = |pt: f32| (pt * 20.0).round().max(0.0) as u64;
    let (pw, ph) = (tw_(sheet.w), tw_(sheet.h));
    let (ml, mr, mt, mb) = (
        tw_(sheet.left),
        tw_(sheet.right),
        tw_(sheet.top),
        tw_(sheet.bottom),
    );
    // The text area, in twips.
    let (tw, th) = (
        pw.saturating_sub(ml + mr).max(2880),
        ph.saturating_sub(mt + mb).max(2880),
    );
    let mut body = String::new();
    let mut media: Vec<(String, Vec<u8>)> = Vec::new();
    for b in blocks {
        match b {
            Block::Heading(l, t) => body.push_str(&para(Some(&format!("Heading{l}")), "", t)),
            Block::Para(t) => body.push_str(&para(None, "", t)),
            Block::Item(n, t) => {
                let mark = match n {
                    Some(n) => format!("{n}.\t"),
                    None => "•\t".into(),
                };
                body.push_str(&para(
                    None,
                    "<w:ind w:left=\"360\" w:hanging=\"360\"/><w:spacing w:after=\"60\"/>",
                    &format!("{mark}{t}"),
                ));
            }
            Block::Table(rows, look) => table_xml(rows, look, &mut body, tw),
            Block::Page(_) => body.push_str("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>"),
            Block::Rule => body.push_str("<w:p><w:pPr><w:pBdr><w:bottom w:val=\"single\" w:sz=\"8\" w:space=\"1\" w:color=\"999999\"/></w:pBdr><w:spacing w:before=\"0\" w:after=\"160\" w:line=\"40\" w:lineRule=\"exact\"/></w:pPr></w:p>"),
            Block::Pic(p, k) => {
                let Some(pic) = pictures.get(*p).and_then(|v| v.get(*k)) else {
                    continue;
                };
                // Its size on the page; the pixel size (at 96 dpi) if the PDF doesn't say.
                let (cx, cy) = if pic.w > 1.0 && pic.h > 1.0 {
                    ((pic.w * EMU_PT) as u64, (pic.h * EMU_PT) as u64)
                } else {
                    let Some((w, h)) = dims(&pic.bytes) else {
                        continue;
                    };
                    (w as u64 * EMU_PX, h as u64 * EMU_PX)
                };
                let n = media.len() + 1;
                body.push_str(&drawing(n, &format!("rIdImg{n}"), cx, cy, tw, th));
                media.push((format!("image{n}.{}", pic.ext), pic.bytes.clone()));
            }
        }
    }
    let doc = format!(
        "{XML}<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\" xmlns:r=\"{REL}\" xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\"><w:body>{body}<w:sectPr><w:pgSz w:w=\"{pw}\" w:h=\"{ph}\"/><w:pgMar w:top=\"{mt}\" w:right=\"{mr}\" w:bottom=\"{mb}\" w:left=\"{ml}\" w:header=\"0\" w:footer=\"0\" w:gutter=\"0\"/></w:sectPr></w:body></w:document>"
    );
    // Sizes in half-points, as Word keeps them.
    let half = |pt: f32| (pt * 2.0).round().clamp(10.0, 144.0) as u32;
    let font = esc(&sheet.font);
    let body = half(sheet.size);
    let after = (sheet.size * 10.0).round() as u32;
    let color = sheet
        .head_color
        .as_ref()
        .map(|c| format!("<w:color w:val=\"{c}\"/>"))
        .unwrap_or_default();
    let heading = |n: u8, size: u32| {
        format!(
            "<w:style w:type=\"paragraph\" w:styleId=\"Heading{n}\"><w:name w:val=\"heading {n}\"/><w:basedOn w:val=\"Normal\"/><w:next w:val=\"Normal\"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before=\"200\" w:after=\"80\"/><w:outlineLvl w:val=\"{}\"/></w:pPr><w:rPr><w:b/>{color}<w:sz w:val=\"{size}\"/></w:rPr></w:style>",
            n - 1
        )
    };
    let styles = format!(
        "{XML}<w:styles xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii=\"{font}\" w:hAnsi=\"{font}\" w:eastAsia=\"{font}\" w:cs=\"{font}\"/><w:sz w:val=\"{body}\"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after=\"{after}\" w:line=\"259\" w:lineRule=\"auto\"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type=\"paragraph\" w:default=\"1\" w:styleId=\"Normal\"><w:name w:val=\"Normal\"/><w:qFormat/></w:style>{}{}{}<w:style w:type=\"table\" w:styleId=\"TableGrid\"><w:name w:val=\"Table Grid\"/></w:style></w:styles>",
        heading(1, half(sheet.heads[0])),
        heading(2, half(sheet.heads[1])),
        heading(3, half(sheet.heads[2])),
    );
    let mut drels = vec![("rIdStyles".to_string(), "styles", "styles.xml".to_string())];
    let mut files: Vec<(String, Vec<u8>)> = Vec::new();
    for (k, (name, bytes)) in media.into_iter().enumerate() {
        drels.push((format!("rIdImg{}", k + 1), "image", format!("media/{name}")));
        files.push((format!("word/media/{name}"), bytes));
    }
    files.push((
        "[Content_Types].xml".into(),
        types(
            &[("jpg", "image/jpeg"), ("png", "image/png")],
            &[
                ("/word/document.xml".into(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"),
                ("/word/styles.xml".into(), "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"),
            ],
        ),
    ));
    files.push((
        "_rels/.rels".into(),
        rels(&[("rId1".into(), "officeDocument", "word/document.xml".into())]),
    ));
    files.push(("word/document.xml".into(), doc.into_bytes()));
    files.push(("word/styles.xml".into(), styles.into_bytes()));
    files.push(("word/_rels/document.xml.rels".into(), rels(&drels)));
    crate::layout::zip_tree(&files)
}

// ---------- PowerPoint ----------

const P_NS: &str = "xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" xmlns:p=\"http://schemas.openxmlformats.org/presentationml/2006/main\"";
const EMPTY_TREE: &str = "<p:nvGrpSpPr><p:cNvPr id=\"1\" name=\"\"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"0\" cy=\"0\"/><a:chOff x=\"0\" y=\"0\"/><a:chExt cx=\"0\" cy=\"0\"/></a:xfrm></p:grpSpPr>";

fn theme() -> String {
    let c = |n: &str, v: &str| format!("<a:{n}><a:srgbClr val=\"{v}\"/></a:{n}>");
    let fill3 = "<a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill>".repeat(3);
    let ln3 =
        "<a:ln w=\"9525\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill></a:ln>".repeat(3);
    let fx3 = "<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3);
    format!(
        "{XML}<a:theme xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" name=\"Plain\"><a:themeElements><a:clrScheme name=\"Plain\"><a:dk1><a:sysClr val=\"windowText\" lastClr=\"000000\"/></a:dk1><a:lt1><a:sysClr val=\"window\" lastClr=\"FFFFFF\"/></a:lt1>{}{}{}{}{}{}{}{}{}{}</a:clrScheme><a:fontScheme name=\"Plain\"><a:majorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"\"/><a:cs typeface=\"\"/></a:majorFont><a:minorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"\"/><a:cs typeface=\"\"/></a:minorFont></a:fontScheme><a:fmtScheme name=\"Plain\"><a:fillStyleLst>{fill3}</a:fillStyleLst><a:lnStyleLst>{ln3}</a:lnStyleLst><a:effectStyleLst>{fx3}</a:effectStyleLst><a:bgFillStyleLst>{fill3}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>",
        c("dk2", "44546A"),
        c("lt2", "E7E6E6"),
        c("accent1", "4472C4"),
        c("accent2", "ED7D31"),
        c("accent3", "A5A5A5"),
        c("accent4", "FFC000"),
        c("accent5", "5B9BD5"),
        c("accent6", "70AD47"),
        c("hlink", "0563C1"),
        c("folHlink", "954F72"),
    )
}

/// A .pptx with one slide per picture, each filling its slide; the slide size follows the first picture.
pub(crate) fn pptx(slides: &[(Vec<u8>, u32, u32)]) -> Result<Vec<u8>, Error> {
    let (w0, h0) = (slides[0].1 as u64, slides[0].2 as u64);
    let cx = 12_192_000u64;
    let cy = (cx * h0 / w0.max(1)).clamp(914_400, 51_206_400);
    let mut files: Vec<(String, Vec<u8>)> = Vec::new();
    let mut over: Vec<(String, &str)> = vec![
        (
            "/ppt/presentation.xml".into(),
            "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml",
        ),
        (
            "/ppt/slideMasters/slideMaster1.xml".into(),
            "application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml",
        ),
        (
            "/ppt/slideLayouts/slideLayout1.xml".into(),
            "application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml",
        ),
        (
            "/ppt/theme/theme1.xml".into(),
            "application/vnd.openxmlformats-officedocument.theme+xml",
        ),
    ];
    let mut prels = vec![
        (
            "rId1".to_string(),
            "slideMaster",
            "slideMasters/slideMaster1.xml".to_string(),
        ),
        ("rId2".to_string(), "theme", "theme/theme1.xml".to_string()),
    ];
    let mut ids = String::new();
    for (k, (bytes, w, h)) in slides.iter().enumerate() {
        let n = k + 1;
        // The picture fitted and centred.
        let s = (cx as f64 / *w as f64).min(cy as f64 / *h as f64);
        let (pw, ph) = ((*w as f64 * s) as u64, (*h as f64 * s) as u64);
        let (x, y) = ((cx - pw) / 2, (cy - ph) / 2);
        let slide = format!(
            "{XML}<p:sld {P_NS}><p:cSld><p:spTree>{EMPTY_TREE}<p:pic><p:nvPicPr><p:cNvPr id=\"2\" name=\"Page {n}\"/><p:cNvPicPr><a:picLocks noChangeAspect=\"1\"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed=\"rId2\"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x=\"{x}\" y=\"{y}\"/><a:ext cx=\"{pw}\" cy=\"{ph}\"/></a:xfrm><a:prstGeom prst=\"rect\"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>"
        );
        files.push((format!("ppt/slides/slide{n}.xml"), slide.into_bytes()));
        files.push((
            format!("ppt/slides/_rels/slide{n}.xml.rels"),
            rels(&[
                (
                    "rId1".into(),
                    "slideLayout",
                    "../slideLayouts/slideLayout1.xml".into(),
                ),
                ("rId2".into(), "image", format!("../media/page{n}.jpg")),
            ]),
        ));
        files.push((format!("ppt/media/page{n}.jpg"), bytes.clone()));
        over.push((
            format!("/ppt/slides/slide{n}.xml"),
            "application/vnd.openxmlformats-officedocument.presentationml.slide+xml",
        ));
        prels.push((
            format!("rId{}", n + 2),
            "slide",
            format!("slides/slide{n}.xml"),
        ));
        let _ = write!(ids, "<p:sldId id=\"{}\" r:id=\"rId{}\"/>", 255 + n, n + 2);
    }
    let pres = format!(
        "{XML}<p:presentation {P_NS} saveSubsetFonts=\"1\"><p:sldMasterIdLst><p:sldMasterId id=\"2147483648\" r:id=\"rId1\"/></p:sldMasterIdLst><p:sldIdLst>{ids}</p:sldIdLst><p:sldSz cx=\"{cx}\" cy=\"{cy}\"/><p:notesSz cx=\"6858000\" cy=\"9144000\"/><p:defaultTextStyle/></p:presentation>"
    );
    let master = format!(
        "{XML}<p:sldMaster {P_NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val=\"FFFFFF\"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>{EMPTY_TREE}</p:spTree></p:cSld><p:clrMap bg1=\"lt1\" tx1=\"dk1\" bg2=\"lt2\" tx2=\"dk2\" accent1=\"accent1\" accent2=\"accent2\" accent3=\"accent3\" accent4=\"accent4\" accent5=\"accent5\" accent6=\"accent6\" hlink=\"hlink\" folHlink=\"folHlink\"/><p:sldLayoutIdLst><p:sldLayoutId id=\"2147483649\" r:id=\"rId1\"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>"
    );
    let layout = format!(
        "{XML}<p:sldLayout {P_NS} type=\"blank\" preserve=\"1\"><p:cSld name=\"Blank\"><p:spTree>{EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>"
    );
    files.push((
        "[Content_Types].xml".into(),
        types(&[("jpg", "image/jpeg")], &over),
    ));
    files.push((
        "_rels/.rels".into(),
        rels(&[(
            "rId1".into(),
            "officeDocument",
            "ppt/presentation.xml".into(),
        )]),
    ));
    files.push(("ppt/presentation.xml".into(), pres.into_bytes()));
    files.push(("ppt/_rels/presentation.xml.rels".into(), rels(&prels)));
    files.push((
        "ppt/slideMasters/slideMaster1.xml".into(),
        master.into_bytes(),
    ));
    files.push((
        "ppt/slideMasters/_rels/slideMaster1.xml.rels".into(),
        rels(&[
            (
                "rId1".into(),
                "slideLayout",
                "../slideLayouts/slideLayout1.xml".into(),
            ),
            ("rId2".into(), "theme", "../theme/theme1.xml".into()),
        ]),
    ));
    files.push((
        "ppt/slideLayouts/slideLayout1.xml".into(),
        layout.into_bytes(),
    ));
    files.push((
        "ppt/slideLayouts/_rels/slideLayout1.xml.rels".into(),
        rels(&[(
            "rId1".into(),
            "slideMaster",
            "../slideMasters/slideMaster1.xml".into(),
        )]),
    ));
    files.push(("ppt/theme/theme1.xml".into(), theme().into_bytes()));
    crate::layout::zip_tree(&files)
}

// ---------- the ops ----------

fn size_line(before: usize, after: usize) -> String {
    let pct = 100.0 * (before as f64 - after as f64) / before.max(1) as f64;
    format!(
        "{} → {} ({:.0}% smaller)",
        crate::pdf::kb(before),
        crate::pdf::kb(after),
        pct
    )
}

pub fn each(op: &crate::pdf::Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    use crate::pdf::Op;
    match op {
        Op::Grayscale => {
            let mut d = load(b, "")?;
            let (drawn, pics) = grayscale(&mut d)?;
            Ok(Out {
                files: vec![(
                    pdf_name(name, "-gray"),
                    crate::pdf::save(&mut d, None)?,
                    PDF,
                )],
                text: Some(format!(
                    "Gray throughout: colours rewritten in {}, {} re-saved in gray.",
                    match drawn {
                        1 => "1 drawing".to_string(),
                        n => format!("{} drawings", group(n)),
                    },
                    match pics {
                        1 => "1 picture".to_string(),
                        n => format!("{} pictures", group(n)),
                    }
                )),
            })
        }
        Op::Compress { level } => {
            let mut d = load(b, "")?;
            let pics = compress(&mut d, level)?;
            let out = save_small(&mut d)?;
            if out.len() >= b.len() {
                return user("This PDF is already as small as it gets at this level.");
            }
            Ok(Out {
                text: Some(format!(
                    "{}\n{} made smaller",
                    size_line(b.len(), out.len()),
                    match pics {
                        1 => "1 picture".to_string(),
                        n => format!("{} pictures", group(n)),
                    }
                )),
                files: vec![(pdf_name(name, "-small"), out, PDF)],
            })
        }
        Op::Tables { excel } => {
            let t = tables(b)?;
            let n = t.len();
            let files: Vec<Part> = if *excel {
                let sheets: Vec<(String, Vec<Vec<String>>)> = t
                    .iter()
                    .enumerate()
                    .map(|(k, r)| (format!("Table {}", k + 1), r.clone()))
                    .collect();
                vec![(
                    format!("{}-tables.xlsx", stem(name)),
                    xlsx(&sheets)?,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )]
            } else {
                t.iter()
                    .enumerate()
                    .map(|(k, r)| {
                        (
                            format!("{}-table-{}.csv", stem(name), k + 1),
                            csv(r).into_bytes(),
                            "text/csv",
                        )
                    })
                    .collect()
            };
            Ok(Out {
                files,
                text: Some(format!(
                    "{} found{}\n\n{}",
                    if n == 1 {
                        "1 table".into()
                    } else {
                        format!("{n} tables")
                    },
                    if *excel { ", one sheet each" } else { "" },
                    csv(&t[0])
                )),
            })
        }
        Op::Word { pictures } => {
            let (blocks, pics, sheet) = crate::pdfx::read_document(b, *pictures)?;
            Ok(Out {
                files: vec![(
                    format!("{}.docx", stem(name)),
                    docx(&blocks, &pics, &sheet)?,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )],
                text: Some(
                    "Text, headings, lists and tables come across; the page layout is approximate."
                        .into(),
                ),
            })
        }
        Op::Slides => {
            let slides = crate::pdf::with_pdfium(b, "", |doc| {
                doc.pages()
                    .iter()
                    .map(|p| {
                        let img = crate::pdfx::draw(&p, 150.0)?;
                        let (w, h) = img.dimensions();
                        Ok((
                            crate::image::encode_rgba(&img, Format::Jpg, 85, "#ffffff")?,
                            w,
                            h,
                        ))
                    })
                    .collect::<Result<Vec<_>, Error>>()
            })?;
            Ok(Out {
                files: vec![(
                    format!("{}.pptx", stem(name)),
                    pptx(&slides)?,
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                )],
                text: Some(format!(
                    "{} slides, one picture of each page.",
                    group(slides.len())
                )),
            })
        }
        _ => unreachable!("not a conversion"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cells_become_numbers_columns_and_csv() {
        assert_eq!(as_number("1,200"), Some(1200.0));
        assert_eq!(as_number("₹4.50"), Some(4.5));
        assert_eq!(as_number("12a"), None);
        assert_eq!(as_number("1.2.3"), None);
        assert_eq!([col(0), col(25), col(26), col(701)], ["A", "Z", "AA", "ZZ"]);
        assert_eq!(
            csv(&[vec!["a,b".into(), "say \"hi\"".into()]]),
            "\"a,b\",\"say \"\"hi\"\"\"\r\n"
        );
        let mut ops = vec![
            Operation::new("rg", vec![1.into(), 0.into(), 0.into()]),
            Operation::new("K", vec![0.into(), 0.into(), 0.into(), 1.into()]),
        ];
        assert!(gray_ops(&mut ops));
        assert_eq!(ops[0].operator, "g");
        assert_eq!(ops[1].operator, "G");
        assert_eq!(num(&ops[1].operands[0]), Some(0.0));
    }
}
