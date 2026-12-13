//! PDF files. lopdf edits the structure (pages, boxes, metadata, passwords); PDFium, loaded at run time,
//! draws pages and reads text. An op takes a file's bytes and gives new files, a text report, or both.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::fmt::Write as _;
use std::sync::{Arc, OnceLock};

use lopdf::encryption::crypt_filters::{Aes256CryptFilter, CryptFilter};
use lopdf::{
    Dictionary, Document, EncryptionState, EncryptionVersion, Object, ObjectId, Permissions,
    Stream, dictionary,
};
use serde::Deserialize;

use crate::Error;

pub type Part = (String, Vec<u8>, &'static str);

/// What an op made: files, a report, or both.
#[derive(Default, Debug)]
pub struct Out {
    pub files: Vec<Part>,
    pub text: Option<String>,
}

const PDF: &str = "application/pdf";
/// Points per millimetre.
pub const MM: f32 = 72.0 / 25.4;
const INHERIT: [&[u8]; 4] = [b"Resources", b"MediaBox", b"CropBox", b"Rotate"];

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Op {
    /// Keep these pages in this order: "1-3, 7, 9-", or all / odd / even / reverse.
    Pages {
        pages: String,
        #[serde(default)]
        suffix: String,
        /// Pages not listed follow, in their old order (reordering rather than picking).
        #[serde(default)]
        rest: bool,
    },
    Delete {
        pages: String,
    },
    /// Each listed page gets `times` more copies right after it.
    Duplicate {
        pages: String,
        times: u32,
    },
    /// ranges: one file per comma group; every: N pages a file; bookmarks: a file per top bookmark; size: at most `mb`.
    Split {
        mode: String,
        #[serde(default)]
        ranges: String,
        #[serde(default)]
        every: u32,
        #[serde(default)]
        mb: f32,
    },
    Rotate {
        pages: String,
        angle: i32,
    },
    /// Millimetres cut from each side as the page is seen.
    Crop {
        pages: String,
        top: f32,
        right: f32,
        bottom: f32,
        left: f32,
    },
    /// Millimetres added to each side.
    Margins {
        pages: String,
        top: f32,
        right: f32,
        bottom: f32,
        left: f32,
    },
    /// Scale every page onto `size` (a4, letter…); orient: auto keeps each page's way round.
    Resize {
        size: String,
        orient: String,
    },
    Nup {
        per: u32,
        size: String,
        #[serde(default)]
        border: bool,
    },
    Booklet {
        size: String,
    },
    Merge {
        name: String,
        #[serde(default)]
        bookmarks: bool,
    },
    /// Fronts and backs from a one-sided scanner: two files, or one with all fronts then all backs.
    Interleave {
        name: String,
        #[serde(default)]
        reverse: bool,
    },
    /// After page `after` (0 = before the first): `blank` empty pages, or the second file's pages.
    Insert {
        after: u32,
        #[serde(default)]
        blank: u32,
    },
    Count,
    Sizes,
    Version,
    Structure,
    SizeReport,
    Fonts,
    Colors,
    Attachments,
    /// Shows the details; any field given is written (blank keeps it).
    Meta {
        #[serde(default)]
        title: String,
        #[serde(default)]
        author: String,
        #[serde(default)]
        subject: String,
        #[serde(default)]
        keywords: String,
    },
    Strip,
    Unlock {
        password: String,
    },
    /// AES-256. `password` opens a locked input; `user` opens the result ("" = no password to open);
    /// `owner` lifts the limits ("" = a random one); `allow`: print, copy, edit, comment, forms.
    Protect {
        #[serde(default)]
        password: String,
        #[serde(default)]
        user: String,
        #[serde(default)]
        owner: String,
        #[serde(default)]
        allow: Vec<String>,
    },
    /// Pages drawn as pictures: `format` jpg, png or webp at `dpi`; `pages` "" = all.
    Render {
        #[serde(default)]
        pages: String,
        format: String,
        dpi: u32,
        #[serde(default = "quality")]
        quality: u8,
    },
    /// One page (from 1) as a PNG `scale` times its size; `trim` cuts the white round it.
    Shot {
        page: u32,
        scale: f32,
        #[serde(default)]
        trim: bool,
    },
    /// Every page small on A4 sheets, `cols` across: JPGs, or one PDF.
    Sheet {
        cols: u32,
        #[serde(default)]
        labels: bool,
        #[serde(default)]
        pdf: bool,
    },
    Text {
        #[serde(default)]
        marks: bool,
    },
    Words,
    Markdown,
    Html,
    Images,
    Links {
        #[serde(default)]
        written: bool,
    },
    Search {
        query: String,
        #[serde(default)]
        case: bool,
        #[serde(default)]
        whole: bool,
    },
    Highlights,
    /// Removes annotations; `links` and `forms` keep those.
    Unannotate {
        #[serde(default)]
        links: bool,
        #[serde(default)]
        forms: bool,
    },
    Flatten,
    Repair,
    Invert,
    Grayscale,
    /// Pictures re-encoded smaller: `level` light, balanced or strong.
    Compress {
        level: String,
    },
    /// Tables as CSV files, or one Excel workbook when `excel`.
    Tables {
        #[serde(default)]
        excel: bool,
    },
    Word {
        #[serde(default)]
        pictures: bool,
    },
    Slides,
    /// Text set on pages: watermarks, page numbers, headers and footers, dates. {page} counts from `start`.
    Stamp {
        marks: Vec<crate::pdfm::Mark>,
        #[serde(default)]
        pages: String,
        #[serde(default = "one")]
        start: u32,
    },
    Unwatermark {
        #[serde(default)]
        text: String,
    },
    /// Blacks out the words in `terms` (one a line) and, when picked, emails, phone numbers, long numbers.
    Redact {
        #[serde(default)]
        terms: String,
        #[serde(default)]
        emails: bool,
        #[serde(default)]
        phones: bool,
        #[serde(default)]
        numbers: bool,
        #[serde(default)]
        case: bool,
        #[serde(default)]
        clean: bool,
    },
    /// Shows the bookmarks as text when `outline` is empty; writes them from it otherwise.
    Bookmarks {
        #[serde(default)]
        outline: String,
    },
    /// Numbers every page of every file in turn: prefix, zero-padded number, suffix.
    Bates {
        #[serde(default)]
        prefix: String,
        #[serde(default)]
        suffix: String,
        start: u64,
        digits: u32,
        at: String,
        size: f32,
    },
    /// The second file's page laid under (or over) the first file's pages.
    Overlay {
        under: bool,
        #[serde(default)]
        first: bool,
    },
    Compare,
    /// Page sizes as seen, form fields with their boxes, and bookmarks, as JSON (the studios' map).
    Describe,
    /// Where `query` is on each page, as JSON boxes in seen points.
    Find {
        query: String,
        #[serde(default)]
        case: bool,
    },
    /// Form values by field name; `flatten` makes them part of the page.
    Fill {
        values: std::collections::BTreeMap<String, String>,
        #[serde(default)]
        flatten: bool,
    },
    AddFields {
        fields: Vec<crate::pdfe::NewField>,
    },
    /// Marks from the editor drawn into the pages, or added as annotations.
    Draw {
        items: Vec<crate::pdfe::Item>,
        #[serde(default)]
        annots: bool,
    },
    /// The pages in a new order, each turned; page 0 is a blank page.
    Arrange {
        pages: Vec<crate::pdfe::Place>,
    },
    /// A PDF form and a CSV: one filled copy per row, named by the `name` column.
    MailMerge {
        #[serde(default)]
        name: String,
        #[serde(default)]
        one_file: bool,
        #[serde(default)]
        keep_form: bool,
    },
    /// An EPUB as clean chapter HTML for the reader (text only, no file).
    Book,
    /// A document (text, Markdown, HTML, EPUB, Word, PowerPoint, Excel) laid out as a PDF; `from` empty picks by file type.
    ToPdf {
        #[serde(default)]
        from: String,
        #[serde(default = "a4")]
        page: String,
        #[serde(default)]
        landscape: bool,
        #[serde(default = "body_size")]
        size: f32,
        #[serde(default = "margin")]
        margin: f32,
    },
}

fn a4() -> String {
    "a4".into()
}
fn body_size() -> f32 {
    10.5
}
fn margin() -> f32 {
    18.0
}

fn one() -> u32 {
    1
}

fn quality() -> u8 {
    85
}

impl Op {
    /// Ops done in `pdfx`: reading through PDFium, or fixes that report what they found.
    pub fn exports(&self) -> bool {
        matches!(
            self,
            Op::Render { .. }
                | Op::Shot { .. }
                | Op::Sheet { .. }
                | Op::Text { .. }
                | Op::Words
                | Op::Markdown
                | Op::Html
                | Op::Images
                | Op::Links { .. }
                | Op::Search { .. }
                | Op::Highlights
                | Op::Unannotate { .. }
                | Op::Flatten
                | Op::Repair
                | Op::Invert
        )
    }

    /// Ops done in `pdfc`: colours and pictures rewritten, or Office files made.
    pub fn converts(&self) -> bool {
        matches!(
            self,
            Op::Grayscale | Op::Compress { .. } | Op::Tables { .. } | Op::Word { .. } | Op::Slides
        )
    }

    /// Ops done in `pdfm` one file at a time.
    pub fn marks(&self) -> bool {
        matches!(
            self,
            Op::Stamp { .. } | Op::Unwatermark { .. } | Op::Redact { .. } | Op::Bookmarks { .. }
        )
    }

    /// Ops that make one result from all the files together.
    pub fn combines(&self) -> bool {
        matches!(
            self,
            Op::Merge { .. }
                | Op::Interleave { .. }
                | Op::Insert { .. }
                | Op::Bates { .. }
                | Op::Overlay { .. }
                | Op::Compare
                | Op::MailMerge { .. }
        )
    }
}

pub(crate) fn stem(name: &str) -> &str {
    match name.rfind('.') {
        Some(i) if i > 0 => &name[..i],
        _ => name,
    }
}

pub(crate) fn user<T>(m: impl Into<String>) -> Result<T, Error> {
    Err(Error::User(m.into()))
}

pub(crate) fn lo(e: lopdf::Error) -> Error {
    Error::Engine(format!("PDF: {e}"))
}

// ---------- load and save ----------

/// Opens a PDF, removing its encryption with `password` ("" works for files that only limit printing or copying).
pub fn load(b: &[u8], password: &str) -> Result<Document, Error> {
    if b.is_empty() {
        return user("This file is empty.");
    }
    if crate::doc::find_bytes(&b[..b.len().min(1024)], b"%PDF").is_none() {
        return user("This isn't a PDF.");
    }
    let locked = || {
        Error::User(if password.is_empty() {
            "This PDF is locked with a password. Open it with Unlock PDF first.".into()
        } else {
            "That password isn't right.".into()
        })
    };
    let mut d =
        match Document::load_mem_with_options(b, lopdf::LoadOptions::with_password(password)) {
            Ok(d) => d,
            Err(lopdf::Error::InvalidPassword) => return Err(locked()),
            Err(e) => {
                return user(format!(
                    "This PDF is damaged and can't be read ({e}). Try Repair PDF."
                ));
            }
        };
    if d.is_encrypted() {
        if !d.was_encrypted() {
            return Err(locked());
        }
        if let Ok(r) = d.trailer.get(b"Encrypt").and_then(Object::as_reference) {
            d.objects.remove(&r);
        }
        d.trailer.remove(b"Encrypt");
        d.encryption_state = None;
    }
    if d.get_pages().is_empty() {
        return user("This PDF has no pages.");
    }
    Ok(d)
}

/// Drops what nothing points at, compresses, and writes; with `enc`, encrypts first.
pub(crate) fn save(
    d: &mut Document,
    enc: Option<(&str, &str, Permissions)>,
) -> Result<Vec<u8>, Error> {
    d.prune_objects();
    d.compress();
    if let Some((u, o, p)) = enc {
        encrypt(d, u, o, p)?;
    }
    let mut v = Vec::new();
    d.save_to(&mut v)
        .map_err(|e| Error::Engine(format!("PDF: {e}")))?;
    Ok(v)
}

fn random<const N: usize>() -> Result<[u8; N], Error> {
    let mut k = [0u8; N];
    getrandom::fill(&mut k).map_err(|e| Error::Engine(format!("random: {e}")))?;
    Ok(k)
}

fn encrypt(
    d: &mut Document,
    user_pw: &str,
    owner_pw: &str,
    perms: Permissions,
) -> Result<(), Error> {
    let owner = if owner_pw.is_empty() {
        random::<16>()?.iter().map(|b| format!("{b:02x}")).collect()
    } else {
        owner_pw.to_string()
    };
    if d.trailer.get(b"ID").is_err() {
        let id = Object::String(random::<16>()?.to_vec(), lopdf::StringFormat::Hexadecimal);
        d.trailer.set("ID", vec![id.clone(), id]);
    }
    // AES-256 (revision 6) needs PDF 1.7 with Adobe's extension level 8, or PDF 2.0.
    if d.version.as_str() < "1.7" {
        d.version = "1.7".into();
    }
    if d.version.as_str() < "2.0" {
        let cat = d.catalog_mut().map_err(lo)?;
        cat.set("Extensions", dictionary! { "ADBE" => dictionary! { "BaseVersion" => Object::Name(b"1.7".to_vec()), "ExtensionLevel" => 8 } });
    }
    let key = random::<32>()?;
    let aes: Arc<dyn CryptFilter> = Arc::new(Aes256CryptFilter);
    let v = EncryptionVersion::V5 {
        encrypt_metadata: true,
        crypt_filters: BTreeMap::from([(b"StdCF".to_vec(), aes)]),
        file_encryption_key: &key,
        stream_filter: b"StdCF".to_vec(),
        string_filter: b"StdCF".to_vec(),
        owner_password: &owner,
        user_password: user_pw,
        permissions: perms,
    };
    let state = EncryptionState::try_from(v).map_err(lo)?;
    d.encrypt(&state).map_err(lo)
}

fn permissions(allow: &[String]) -> Permissions {
    let mut p = Permissions::COPYABLE_FOR_ACCESSIBILITY;
    for a in allow {
        p |= match a.as_str() {
            "print" => Permissions::PRINTABLE | Permissions::PRINTABLE_IN_HIGH_QUALITY,
            "copy" => Permissions::COPYABLE,
            "edit" => Permissions::MODIFIABLE | Permissions::ASSEMBLABLE,
            "comment" => Permissions::ANNOTABLE,
            "forms" => Permissions::FILLABLE,
            _ => Permissions::empty(),
        };
    }
    p
}

// ---------- pages ----------

fn num(d: &Document, o: &Object) -> Option<f32> {
    match d.dereference(o).ok()?.1 {
        Object::Integer(i) => Some(*i as f32),
        Object::Real(r) => Some(*r as f32),
        _ => None,
    }
}

fn get_box(d: &Document, dict: &Dictionary, key: &[u8]) -> Option<[f32; 4]> {
    let a = d.dereference(dict.get(key).ok()?).ok()?.1.as_array().ok()?;
    if a.len() != 4 {
        return None;
    }
    let v: Vec<f32> = a.iter().filter_map(|o| num(d, o)).collect();
    (v.len() == 4).then(|| {
        [
            v[0].min(v[2]),
            v[1].min(v[3]),
            v[0].max(v[2]),
            v[1].max(v[3]),
        ]
    })
}

fn box_obj(b: [f32; 4]) -> Object {
    Object::Array(
        b.iter()
            .map(|v| Object::Real((*v as f64 * 1000.0).round() / 1000.0))
            .collect(),
    )
}

/// A page attribute, from the page or the nearest /Pages above it.
fn inherited(d: &Document, mut id: ObjectId, key: &[u8]) -> Option<Object> {
    for _ in 0..64 {
        let dict = d.get_dictionary(id).ok()?;
        if let Ok(v) = dict.get(key) {
            return Some(v.clone());
        }
        id = dict.get(b"Parent").ok()?.as_reference().ok()?;
    }
    None
}

/// The visible area: CropBox inside MediaBox, Letter when a page names neither.
pub(crate) fn page_box(d: &Document, id: ObjectId) -> [f32; 4] {
    let Ok(dict) = d.get_dictionary(id) else {
        return [0.0, 0.0, 612.0, 792.0];
    };
    let m = get_box(d, dict, b"MediaBox").unwrap_or([0.0, 0.0, 612.0, 792.0]);
    match get_box(d, dict, b"CropBox") {
        Some(c) => {
            let b = [
                c[0].max(m[0]),
                c[1].max(m[1]),
                c[2].min(m[2]),
                c[3].min(m[3]),
            ];
            if b[2] - b[0] > 1.0 && b[3] - b[1] > 1.0 {
                b
            } else {
                m
            }
        }
        None => m,
    }
}

pub(crate) fn rotation(d: &Document, id: ObjectId) -> i64 {
    d.get_dictionary(id)
        .ok()
        .and_then(|p| p.get(b"Rotate").ok())
        .and_then(|o| num(d, o))
        .map_or(0, |r| (r as i64).rem_euclid(360) / 90 * 90)
}

/// Width and height as the page is seen (turned by /Rotate).
pub(crate) fn seen_size(d: &Document, id: ObjectId) -> (f32, f32) {
    let b = page_box(d, id);
    let (w, h) = (b[2] - b[0], b[3] - b[1]);
    if rotation(d, id) % 180 == 90 {
        (h, w)
    } else {
        (w, h)
    }
}

/// Copies inherited attributes onto every page and hangs them all from the root /Pages. Returns (root, pages).
pub(crate) fn flatten(d: &mut Document) -> Result<(ObjectId, Vec<ObjectId>), Error> {
    let ids: Vec<ObjectId> = d.get_pages().values().copied().collect();
    for &id in &ids {
        for key in INHERIT {
            if !d.get_dictionary(id).map_err(lo)?.has(key)
                && let Some(v) = inherited(d, id, key)
            {
                d.get_dictionary_mut(id).map_err(lo)?.set(key, v);
            }
        }
        if !d.get_dictionary(id).map_err(lo)?.has(b"Resources") {
            d.get_dictionary_mut(id)
                .map_err(lo)?
                .set("Resources", Dictionary::new());
        }
    }
    let root = d
        .catalog()
        .map_err(lo)?
        .get(b"Pages")
        .and_then(Object::as_reference)
        .map_err(lo)?;
    set_kids(d, root, &ids)?;
    Ok((root, ids))
}

pub(crate) fn set_kids(d: &mut Document, root: ObjectId, ids: &[ObjectId]) -> Result<(), Error> {
    for &id in ids {
        d.get_dictionary_mut(id)
            .map_err(lo)?
            .set("Parent", Object::Reference(root));
    }
    let r = d.get_dictionary_mut(root).map_err(lo)?;
    r.set(
        "Kids",
        ids.iter()
            .map(|i| Object::Reference(*i))
            .collect::<Vec<_>>(),
    );
    r.set("Count", ids.len() as i64);
    r.remove(b"Parent");
    Ok(())
}

/// Bookmarks and page labels point at old pages; drop them when pages go.
fn forget_pages(d: &mut Document) -> Result<(), Error> {
    let cat = d.catalog_mut().map_err(lo)?;
    for k in [&b"Outlines"[..], b"PageLabels", b"OpenAction"] {
        cat.remove(k);
    }
    Ok(())
}

/// "1-3, 7, 9-" (counted from 1; "end" or "last" allowed; "5-2" runs backwards) as indexes from 0, in the order written.
pub fn parse_pages(s: &str, n: usize) -> Result<Vec<usize>, Error> {
    let t = s.trim().to_lowercase().replace(['–', '—'], "-");
    match t.as_str() {
        "" | "all" => return Ok((0..n).collect()),
        "odd" => return Ok((0..n).step_by(2).collect()),
        "even" => return Ok((1..n).step_by(2).collect()),
        "reverse" => return Ok((0..n).rev().collect()),
        _ => {}
    }
    let mut out = Vec::new();
    for part in t.split([',', ';']) {
        let p = part.trim();
        if p.is_empty() {
            continue;
        }
        let (a, b) = p.split_once('-').unwrap_or((p, p));
        let read = |x: &str, or: usize| -> Result<usize, Error> {
            let x = x.trim();
            match x {
                "" => Ok(or),
                "end" | "last" => Ok(n),
                _ => x.parse::<usize>().map_err(|_| {
                    Error::User(format!(
                        "\"{p}\" isn't a page number. Write pages like 1-3, 5, 8-."
                    ))
                }),
            }
        };
        let (a, b) = (read(a, 1)?, read(b, n)?);
        for v in [a, b] {
            if v == 0 || v > n {
                return user(format!(
                    "This PDF has {n} page{}, so there's no page {v}.",
                    if n == 1 { "" } else { "s" }
                ));
            }
        }
        if a <= b {
            out.extend(a - 1..b);
        } else {
            out.extend((b - 1..a).rev());
        }
    }
    if out.is_empty() {
        return user("Write which pages, like 1-3, 5.");
    }
    Ok(out)
}

/// The document with only these pages (indexes from 0, repeats allowed), in this order.
pub(crate) fn keep(d: &mut Document, picks: &[usize]) -> Result<(), Error> {
    let (root, ids) = flatten(d)?;
    let mut used = HashSet::new();
    let mut out = Vec::with_capacity(picks.len());
    for &i in picks {
        let id = ids[i];
        if used.insert(id) {
            out.push(id);
        } else {
            // A repeat shares the drawing but not the links and fields, which belong to one page.
            let mut copy = d.get_dictionary(id).map_err(lo)?.clone();
            copy.remove(b"Annots");
            out.push(d.add_object(copy));
        }
    }
    if used.len() < ids.len() {
        forget_pages(d)?;
    }
    set_kids(d, root, &out)
}

/// Copies pages, and everything they use, from one document into another.
pub(crate) struct Copier<'a> {
    src: &'a Document,
    map: HashMap<ObjectId, ObjectId>,
    pages: HashSet<ObjectId>,
}

impl<'a> Copier<'a> {
    pub(crate) fn new(src: &'a Document) -> Self {
        Copier {
            src,
            map: HashMap::new(),
            pages: src.get_pages().values().copied().collect(),
        }
    }

    /// The new page's id; pages not copied (yet) become null where something points at them.
    pub(crate) fn page(
        &mut self,
        dst: &mut Document,
        id: ObjectId,
        parent: ObjectId,
    ) -> Result<ObjectId, Error> {
        let new = *self.map.entry(id).or_insert_with(|| dst.new_object_id());
        let mut dict = self.src.get_dictionary(id).map_err(lo)?.clone();
        for key in INHERIT {
            if !dict.has(key)
                && let Some(v) = inherited(self.src, id, key)
            {
                dict.set(key, v);
            }
        }
        dict.remove(b"Parent");
        dict.remove(b"B");
        let mut obj = Object::Dictionary(dict);
        self.fix(dst, &mut obj)?;
        if let Object::Dictionary(d) = &mut obj {
            d.set("Parent", Object::Reference(parent));
        }
        dst.objects.insert(new, obj);
        Ok(new)
    }

    fn fix(&mut self, dst: &mut Document, o: &mut Object) -> Result<(), Error> {
        match o {
            Object::Reference(r) => {
                if self.pages.contains(r) && !self.map.contains_key(r) {
                    *o = Object::Null;
                } else {
                    *r = self.copy(dst, *r)?;
                }
            }
            Object::Array(a) => {
                for x in a {
                    self.fix(dst, x)?;
                }
            }
            Object::Dictionary(d) => {
                for (_, v) in d.iter_mut() {
                    self.fix(dst, v)?;
                }
            }
            Object::Stream(s) => {
                for (_, v) in s.dict.iter_mut() {
                    self.fix(dst, v)?;
                }
            }
            _ => {}
        }
        Ok(())
    }

    fn copy(&mut self, dst: &mut Document, id: ObjectId) -> Result<ObjectId, Error> {
        if let Some(n) = self.map.get(&id) {
            return Ok(*n);
        }
        let new = dst.new_object_id();
        self.map.insert(id, new);
        let mut o = self.src.get_object(id).cloned().unwrap_or(Object::Null);
        self.fix(dst, &mut o)?;
        dst.objects.insert(new, o);
        Ok(new)
    }

    /// Form fields whose widgets came across, so the copy is still fillable.
    fn fields(&mut self, dst: &mut Document) -> Result<(), Error> {
        let Ok(form) = self
            .src
            .catalog()
            .and_then(|c| c.get_deref(b"AcroForm", self.src))
            .and_then(Object::as_dict)
        else {
            return Ok(());
        };
        let form = form.clone();
        let fields: Vec<ObjectId> = form
            .get_deref(b"Fields", self.src)
            .and_then(Object::as_array)
            .map(|a| a.iter().filter_map(|o| o.as_reference().ok()).collect())
            .unwrap_or_default();
        let kept: Vec<ObjectId> = fields
            .into_iter()
            .filter(|f| self.map.contains_key(f))
            .map(|f| self.map[&f])
            .collect();
        if kept.is_empty() {
            return Ok(());
        }
        let cat = dst.catalog().map_err(lo)?;
        let mut mine = cat
            .get_deref(b"AcroForm", dst)
            .and_then(Object::as_dict)
            .cloned()
            .unwrap_or_default();
        let mut all: Vec<Object> = mine
            .get(b"Fields")
            .and_then(Object::as_array)
            .cloned()
            .unwrap_or_default();
        all.extend(kept.into_iter().map(Object::Reference));
        mine.set("Fields", all);
        for key in [&b"DA"[..], b"DR", b"NeedAppearances"] {
            if !mine.has(key)
                && let Ok(v) = form.get(key)
            {
                let mut v = v.clone();
                self.fix(dst, &mut v)?;
                mine.set(key, v);
            }
        }
        let id = dst.add_object(mine);
        dst.catalog_mut()
            .map_err(lo)?
            .set("AcroForm", Object::Reference(id));
        Ok(())
    }
}

/// An empty document: (document, its /Pages id).
fn blank_doc(version: &str) -> (Document, ObjectId) {
    let mut d = Document::with_version(version);
    let pages = d.add_object(
        dictionary! { "Type" => "Pages", "Kids" => Vec::<Object>::new(), "Count" => 0 },
    );
    let cat =
        d.add_object(dictionary! { "Type" => "Catalog", "Pages" => Object::Reference(pages) });
    d.trailer.set("Root", Object::Reference(cat));
    (d, pages)
}

/// A new PDF with these pages of `src` (indexes from 0).
fn extract(src: &Document, picks: &[usize]) -> Result<Vec<u8>, Error> {
    let ids: Vec<ObjectId> = src.get_pages().values().copied().collect();
    let (mut d, root) = blank_doc(&src.version);
    let mut c = Copier::new(src);
    // Reserve every chosen page first, so links between them survive.
    for &i in picks {
        c.map.entry(ids[i]).or_insert_with(|| d.new_object_id());
    }
    let mut out = Vec::new();
    for &i in picks {
        out.push(c.page(&mut d, ids[i], root)?);
    }
    c.fields(&mut d)?;
    set_kids(&mut d, root, &out)?;
    save(&mut d, None)
}

fn outline(d: &mut Document, items: &[(String, ObjectId)]) -> Result<(), Error> {
    if items.is_empty() {
        return Ok(());
    }
    let root = d.new_object_id();
    let ids: Vec<ObjectId> = items.iter().map(|_| d.new_object_id()).collect();
    for (k, (title, page)) in items.iter().enumerate() {
        let mut it = dictionary! {
            "Title" => Object::string_literal(title.as_bytes().to_vec()),
            "Parent" => Object::Reference(root),
            "Dest" => vec![Object::Reference(*page), Object::Name(b"Fit".to_vec())],
        };
        if k > 0 {
            it.set("Prev", Object::Reference(ids[k - 1]));
        }
        if k + 1 < ids.len() {
            it.set("Next", Object::Reference(ids[k + 1]));
        }
        d.objects.insert(ids[k], Object::Dictionary(it));
    }
    d.objects.insert(
        root,
        Object::Dictionary(dictionary! {
            "Type" => "Outlines",
            "First" => Object::Reference(ids[0]),
            "Last" => Object::Reference(*ids.last().unwrap()),
            "Count" => ids.len() as i64,
        }),
    );
    let cat = d.catalog_mut().map_err(lo)?;
    cat.set("Outlines", Object::Reference(root));
    cat.set("PageMode", "UseOutlines");
    Ok(())
}

/// Text for a PDF string: plain when it fits Latin-1's printable part, UTF-16 otherwise.
pub(crate) fn pdf_string(s: &str) -> Object {
    if s.chars().all(|c| (' '..='~').contains(&c)) {
        Object::string_literal(s.as_bytes().to_vec())
    } else {
        let mut b = vec![0xFE, 0xFF];
        for u in s.encode_utf16() {
            b.extend_from_slice(&u.to_be_bytes());
        }
        Object::String(b, lopdf::StringFormat::Hexadecimal)
    }
}

pub(crate) fn text_of(o: &Object) -> String {
    match o {
        Object::String(b, _) => {
            lopdf::decode_text_string(o).unwrap_or_else(|_| String::from_utf8_lossy(b).into_owned())
        }
        Object::Name(n) => String::from_utf8_lossy(n).into_owned(),
        Object::Integer(i) => i.to_string(),
        Object::Real(r) => r.to_string(),
        Object::Boolean(b) => b.to_string(),
        _ => String::new(),
    }
}

// ---------- drawing pages onto pages ----------

pub(crate) type Mat = [f32; 6];

pub(crate) fn mul(a: Mat, b: Mat) -> Mat {
    // a then b: [x y 1]·a·b
    [
        a[0] * b[0] + a[1] * b[2],
        a[0] * b[1] + a[1] * b[3],
        a[2] * b[0] + a[3] * b[2],
        a[2] * b[1] + a[3] * b[3],
        a[4] * b[0] + a[5] * b[2] + b[4],
        a[4] * b[1] + a[5] * b[3] + b[5],
    ]
}

/// From page space to the page as seen (turned by /Rotate, its visible box's corner at 0,0).
pub(crate) fn seen(b: [f32; 4], rot: i64) -> Mat {
    let (w, h) = (b[2] - b[0], b[3] - b[1]);
    let t = [1.0, 0.0, 0.0, 1.0, -b[0], -b[1]];
    let r = match rot {
        90 => [0.0, -1.0, 1.0, 0.0, 0.0, w],
        180 => [-1.0, 0.0, 0.0, -1.0, w, h],
        270 => [0.0, 1.0, -1.0, 0.0, h, 0.0],
        _ => [1.0, 0.0, 0.0, 1.0, 0.0, 0.0],
    };
    mul(t, r)
}

pub(crate) fn cm(m: Mat) -> String {
    format!(
        "{:.4} {:.4} {:.4} {:.4} {:.3} {:.3} cm",
        m[0], m[1], m[2], m[3], m[4], m[5]
    )
}

/// A page as a Form XObject: (id, visible box, rotation).
pub(crate) fn as_form(d: &mut Document, id: ObjectId) -> Result<(ObjectId, [f32; 4], i64), Error> {
    let content = d.get_page_content(id);
    let b = page_box(d, id);
    let res = d
        .get_dictionary(id)
        .map_err(lo)?
        .get(b"Resources")
        .cloned()
        .unwrap_or_else(|_| Object::Dictionary(Dictionary::new()));
    let mut s = Stream::new(
        dictionary! { "Type" => "XObject", "Subtype" => "Form", "BBox" => box_obj(b), "Resources" => res },
        content,
    );
    let _ = s.compress();
    Ok((d.add_object(s), b, rotation(d, id)))
}

/// Draws a form, as its page is seen, centred and scaled to fit the cell [x, y, w, h].
pub(crate) fn place(
    out: &mut String,
    name: &str,
    b: [f32; 4],
    rot: i64,
    cell: [f32; 4],
    border: bool,
) {
    let (w, h) = if rot % 180 == 90 {
        (b[3] - b[1], b[2] - b[0])
    } else {
        (b[2] - b[0], b[3] - b[1])
    };
    let s = (cell[2] / w).min(cell[3] / h);
    let (x, y) = (
        cell[0] + (cell[2] - w * s) / 2.0,
        cell[1] + (cell[3] - h * s) / 2.0,
    );
    let m = mul(seen(b, rot), [s, 0.0, 0.0, s, x, y]);
    let _ = writeln!(out, "q {} /{name} Do Q", cm(m));
    if border {
        let _ = writeln!(
            out,
            "q 0.5 w 0.6 G {x:.2} {y:.2} {:.2} {:.2} re S Q",
            w * s,
            h * s
        );
    }
}

/// Replaces the pages with sheets; each sheet draws the listed pages (None = blank) in its cells.
fn impose(
    d: &mut Document,
    sheet: (f32, f32),
    cells: &[[f32; 4]],
    layout: &[Vec<Option<usize>>],
    border: bool,
    labels: bool,
) -> Result<(), Error> {
    let (root, ids) = flatten(d)?;
    let forms: Vec<(ObjectId, [f32; 4], i64)> = ids
        .iter()
        .map(|&id| as_form(d, id))
        .collect::<Result<_, _>>()?;
    let mut sheets = Vec::new();
    for slots in layout {
        let mut content = String::new();
        let mut xo = Dictionary::new();
        for (k, slot) in slots.iter().enumerate() {
            if let Some(i) = slot {
                let (fid, b, rot) = forms[*i];
                let name = format!("P{k}");
                let [x, y, w, h] = cells[k];
                if labels {
                    // The page number under its picture, Helvetica 8 pt (digits are 4.45 pt wide).
                    let t = (i + 1).to_string();
                    let tx = x + (w - 4.45 * t.len() as f32) / 2.0;
                    let _ = writeln!(
                        content,
                        "BT 0.35 g /F0 8 Tf {tx:.2} {:.2} Td ({t}) Tj ET",
                        y + 2.0
                    );
                    place(
                        &mut content,
                        &name,
                        b,
                        rot,
                        [x, y + 13.0, w, h - 13.0],
                        border,
                    );
                } else {
                    place(&mut content, &name, b, rot, cells[k], border);
                }
                xo.set(name, Object::Reference(fid));
            }
        }
        let mut s = Stream::new(Dictionary::new(), content.into_bytes());
        let _ = s.compress();
        let cid = d.add_object(s);
        sheets.push(d.add_object(dictionary! {
            "Type" => "Page",
            "MediaBox" => box_obj([0.0, 0.0, sheet.0, sheet.1]),
            "Resources" => if labels {
                dictionary! {
                    "XObject" => xo,
                    "Font" => dictionary! { "F0" => dictionary! { "Type" => "Font", "Subtype" => "Type1", "BaseFont" => "Helvetica" } },
                }
            } else {
                dictionary! { "XObject" => xo }
            },
            "Contents" => Object::Reference(cid),
        }));
    }
    forget_pages(d)?;
    set_kids(d, root, &sheets)
}

fn sheet_size(size: &str, first: (f32, f32)) -> Result<(f32, f32), Error> {
    if size == "same" {
        return Ok(first);
    }
    crate::doc::page_size(size, false)
}

fn nup(d: &mut Document, per: u32, size: &str, border: bool) -> Result<(), Error> {
    let (cols, rows) = match per {
        2 => (2, 1),
        4 => (2, 2),
        6 => (3, 2),
        9 => (3, 3),
        16 => (4, 4),
        _ => return user("Pick 2, 4, 6, 9 or 16 pages a sheet."),
    };
    let ids: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let (pw, ph) = seen_size(d, ids[0]);
    let base = sheet_size(size, (pw, ph))?;
    let (bw, bh) = (base.0.min(base.1), base.0.max(base.1));
    // Upright or sideways: whichever shows the pages larger.
    let fit = |w: f32, h: f32| (w / cols as f32 / pw).min(h / rows as f32 / ph);
    let sheet = if fit(bh, bw) > fit(bw, bh) {
        (bh, bw)
    } else {
        (bw, bh)
    };
    let (m, g) = (6.0 * MM, 3.0 * MM);
    let cw = (sheet.0 - 2.0 * m - g * (cols - 1) as f32) / cols as f32;
    let ch = (sheet.1 - 2.0 * m - g * (rows - 1) as f32) / rows as f32;
    let mut cells = Vec::new();
    for r in 0..rows {
        for c in 0..cols {
            cells.push([
                m + c as f32 * (cw + g),
                sheet.1 - m - (r + 1) as f32 * ch - r as f32 * g,
                cw,
                ch,
            ]);
        }
    }
    let per = per as usize;
    let layout: Vec<Vec<Option<usize>>> = (0..ids.len().div_ceil(per))
        .map(|s| {
            (0..per)
                .map(|k| Some(s * per + k).filter(|i| *i < ids.len()))
                .collect()
        })
        .collect();
    impose(d, sheet, &cells, &layout, border, false)
}

/// Every page small on portrait A4 sheets, `cols` × `rows`, each with its number when `labels`.
pub(crate) fn contact(d: &mut Document, cols: u32, rows: u32, labels: bool) -> Result<(), Error> {
    let n = d.get_pages().len();
    let sheet = crate::doc::page_size("a4", false)?;
    let (m, g) = (10.0 * MM, 4.0 * MM);
    let cw = (sheet.0 - 2.0 * m - g * (cols - 1) as f32) / cols as f32;
    let ch = (sheet.1 - 2.0 * m - g * (rows - 1) as f32) / rows as f32;
    let mut cells = Vec::new();
    for r in 0..rows {
        for c in 0..cols {
            cells.push([
                m + c as f32 * (cw + g),
                sheet.1 - m - (r + 1) as f32 * ch - r as f32 * g,
                cw,
                ch,
            ]);
        }
    }
    let per = (cols * rows) as usize;
    let layout: Vec<Vec<Option<usize>>> = (0..n.div_ceil(per))
        .map(|s| {
            (0..per)
                .map(|k| Some(s * per + k).filter(|i| *i < n))
                .collect()
        })
        .collect();
    impose(d, sheet, &cells, &layout, true, labels)
}

/// Saddle-stitch order: fold the printed stack in half and the pages run 1, 2, 3…
fn booklet(d: &mut Document, size: &str) -> Result<(), Error> {
    let ids: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let (pw, ph) = seen_size(d, ids[0]);
    let sheet = if size == "same" {
        (pw * 2.0, ph)
    } else {
        let (w, h) = sheet_size(size, (pw, ph))?;
        (w.max(h), w.min(h))
    };
    let n = ids.len().div_ceil(4) * 4;
    let at = |i: usize| Some(i).filter(|i| *i < ids.len());
    let mut layout = Vec::new();
    for s in 0..n / 4 {
        layout.push(vec![at(n - 1 - 2 * s), at(2 * s)]);
        layout.push(vec![at(2 * s + 1), at(n - 2 - 2 * s)]);
    }
    let half = sheet.0 / 2.0;
    impose(
        d,
        sheet,
        &[[0.0, 0.0, half, sheet.1], [half, 0.0, half, sheet.1]],
        &layout,
        false,
        false,
    )
}

// ---------- boxes ----------

/// [top, right, bottom, left] as seen, turned into page space.
fn sides_in_page(rot: i64, s: [f32; 4]) -> [f32; 4] {
    let [t, r, b, l] = s;
    match rot {
        90 => [r, b, l, t],
        180 => [b, l, t, r],
        270 => [l, t, r, b],
        _ => s,
    }
}

fn crop(d: &mut Document, picks: &[usize], sides: [f32; 4]) -> Result<(), Error> {
    let (_, ids) = flatten(d)?;
    for &i in picks {
        let id = ids[i];
        let [t, r, b, l] = sides_in_page(rotation(d, id), sides.map(|v| v.max(0.0) * MM));
        let x = page_box(d, id);
        let nb = [x[0] + l, x[1] + b, x[2] - r, x[3] - t];
        if nb[2] - nb[0] < 9.0 || nb[3] - nb[1] < 9.0 {
            return user(format!(
                "That cuts away all of page {}. Use smaller amounts.",
                i + 1
            ));
        }
        let p = d.get_dictionary_mut(id).map_err(lo)?;
        p.set("MediaBox", box_obj(nb));
        p.set("CropBox", box_obj(nb));
        for k in [&b"TrimBox"[..], b"BleedBox", b"ArtBox"] {
            p.remove(k);
        }
    }
    Ok(())
}

fn margins(d: &mut Document, picks: &[usize], sides: [f32; 4]) -> Result<(), Error> {
    let (_, ids) = flatten(d)?;
    for &i in picks {
        let id = ids[i];
        let [t, r, b, l] = sides_in_page(rotation(d, id), sides.map(|v| v.max(0.0) * MM));
        let x = page_box(d, id);
        let nb = [x[0] - l, x[1] - b, x[2] + r, x[3] + t];
        let p = d.get_dictionary_mut(id).map_err(lo)?;
        p.set("MediaBox", box_obj(nb));
        p.set("CropBox", box_obj(nb));
    }
    Ok(())
}

fn resize(d: &mut Document, size: &str, orient: &str) -> Result<(), Error> {
    let (sw, sh) = crate::doc::page_size(size, false)?;
    let (_, ids) = flatten(d)?;
    for id in ids {
        let rot = rotation(d, id);
        let (vw, vh) = seen_size(d, id);
        let land = match orient {
            "portrait" => false,
            "landscape" => true,
            _ => vw > vh,
        };
        let (tw, th) = if land {
            (sh.max(sw), sh.min(sw))
        } else {
            (sw.min(sh), sw.max(sh))
        };
        // In page space the target turns with the page.
        let (tw, th) = if rot % 180 == 90 { (th, tw) } else { (tw, th) };
        let b = page_box(d, id);
        let (cw, ch) = (b[2] - b[0], b[3] - b[1]);
        let s = (tw / cw).min(th / ch);
        let (e, f) = (
            (tw - cw * s) / 2.0 - b[0] * s,
            (th - ch * s) / 2.0 - b[1] * s,
        );
        wrap_content(
            d,
            id,
            &format!("q {}\n", cm([s, 0.0, 0.0, s, e, f])),
            "\nQ\n",
        )?;
        // Links and fields move with the drawing.
        let annots: Vec<ObjectId> = d
            .get_dictionary(id)
            .ok()
            .and_then(|p| p.get_deref(b"Annots", d).ok())
            .and_then(|a| a.as_array().ok())
            .map(|a| a.iter().filter_map(|o| o.as_reference().ok()).collect())
            .unwrap_or_default();
        for a in annots {
            if let Ok(ad) = d.get_dictionary(a)
                && let Some(r) = get_box(d, ad, b"Rect")
            {
                let nr = [r[0] * s + e, r[1] * s + f, r[2] * s + e, r[3] * s + f];
                d.get_dictionary_mut(a)
                    .map_err(lo)?
                    .set("Rect", box_obj(nr));
            }
        }
        let p = d.get_dictionary_mut(id).map_err(lo)?;
        p.set("MediaBox", box_obj([0.0, 0.0, tw, th]));
        for k in [&b"CropBox"[..], b"TrimBox", b"BleedBox", b"ArtBox"] {
            p.remove(k);
        }
    }
    Ok(())
}

/// Puts `pre` before and `post` after a page's drawing.
pub(crate) fn wrap_content(
    d: &mut Document,
    id: ObjectId,
    pre: &str,
    post: &str,
) -> Result<(), Error> {
    let old: Vec<Object> = match d.get_dictionary(id).map_err(lo)?.get(b"Contents") {
        Ok(Object::Array(a)) => a.clone(),
        Ok(o @ Object::Reference(_)) => vec![o.clone()],
        _ => vec![],
    };
    let a = d.add_object(Stream::new(Dictionary::new(), pre.as_bytes().to_vec()));
    let z = d.add_object(Stream::new(Dictionary::new(), post.as_bytes().to_vec()));
    let mut all = vec![Object::Reference(a)];
    all.extend(old);
    all.push(Object::Reference(z));
    d.get_dictionary_mut(id).map_err(lo)?.set("Contents", all);
    Ok(())
}

pub(crate) fn blank_page(d: &mut Document, like: ObjectId) -> ObjectId {
    let b = page_box(d, like);
    let rot = rotation(d, like);
    d.add_object(dictionary! { "Type" => "Page", "MediaBox" => box_obj(b), "Rotate" => rot, "Resources" => Dictionary::new() })
}

// ---------- reports ----------

const PAPERS: [(&str, f32, f32); 10] = [
    ("A3", 297.0, 420.0),
    ("A4", 210.0, 297.0),
    ("A5", 148.0, 210.0),
    ("A6", 105.0, 148.0),
    ("B5", 176.0, 250.0),
    ("Letter", 215.9, 279.4),
    ("Legal", 215.9, 355.6),
    ("Tabloid", 279.4, 431.8),
    ("Executive", 184.15, 266.7),
    ("ID card", 53.98, 85.6),
];

fn paper(w: f32, h: f32) -> String {
    let (a, b) = (w.min(h), w.max(h));
    let way = if (w - h).abs() < 1.0 {
        "square"
    } else if w > h {
        "landscape"
    } else {
        "portrait"
    };
    match PAPERS
        .iter()
        .find(|(_, pw, ph)| (a - pw).abs() <= 2.0 && (b - ph).abs() <= 2.0)
    {
        Some((n, _, _)) => format!("{n} {way}, {w:.0} × {h:.0} mm"),
        None => format!("{w:.0} × {h:.0} mm, {way}"),
    }
}

fn sizes(d: &Document) -> String {
    let ids: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let names: Vec<String> = ids
        .iter()
        .map(|&id| {
            let (w, h) = seen_size(d, id);
            paper(w / MM, h / MM)
        })
        .collect();
    let mut t = String::new();
    let mut i = 0;
    while i < names.len() {
        let mut j = i;
        while j + 1 < names.len() && names[j + 1] == names[i] {
            j += 1;
        }
        let pages = if i == j {
            format!("Page {}", i + 1)
        } else {
            format!("Pages {}–{}", i + 1, j + 1)
        };
        let _ = writeln!(t, "{pages}: {}", names[i]);
        i = j + 1;
    }
    let distinct: HashSet<&String> = names.iter().collect();
    if distinct.len() > 1 {
        let _ = writeln!(
            t,
            "\n{} different page sizes. Resize PDF Pages can make them all one size.",
            distinct.len()
        );
    }
    t
}

fn header_version(b: &[u8]) -> String {
    crate::doc::find_bytes(&b[..b.len().min(1024)], b"%PDF-")
        .map(|i| b[i + 5..].iter().take(3).map(|c| *c as char).collect())
        .unwrap_or_else(|| "?".into())
}

fn xmp(d: &Document) -> Option<String> {
    let id = d
        .catalog()
        .ok()?
        .get(b"Metadata")
        .ok()?
        .as_reference()
        .ok()?;
    let s = d.get_object(id).ok()?.as_stream().ok()?;
    Some(
        String::from_utf8_lossy(
            &s.decompressed_content()
                .unwrap_or_else(|_| s.content.clone()),
        )
        .into_owned(),
    )
}

/// `key="v"` or `<key>v</key>` in an XMP packet.
fn xmp_value(x: &str, key: &str) -> Option<String> {
    let i = x.find(key)? + key.len();
    let v: String = x[i..]
        .trim_start_matches(['=', '"', '\'', '>', ' '])
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric())
        .collect();
    (!v.is_empty()).then_some(v)
}

fn version(b: &[u8], d: &Document) -> String {
    let head = header_version(b);
    let cat_v = d
        .catalog()
        .ok()
        .and_then(|c| c.get(b"Version").ok())
        .map(text_of);
    let ver = match &cat_v {
        Some(v) if v.as_str() > head.as_str() => v.clone(),
        _ => head.clone(),
    };
    let mut t = format!("PDF version {ver}");
    if let Some(v) = cat_v.filter(|v| v.as_str() > head.as_str()) {
        let _ = write!(
            t,
            " (the header says {head}; the document raises it to {v})"
        );
    }
    t.push('\n');
    let first = &b[..b.len().min(2048)];
    let lin = crate::doc::find_bytes(first, b"/Linearized").is_some();
    let saves = b.windows(5).filter(|w| w == b"%%EOF").count();
    let x = xmp(d).unwrap_or_default();
    let pdfa = xmp_value(&x, "pdfaid:part").map(|part| {
        format!(
            "PDF/A-{part}{}",
            xmp_value(&x, "pdfaid:conformance")
                .unwrap_or_default()
                .to_lowercase()
        )
    });
    let tagged = d
        .catalog()
        .ok()
        .and_then(|c| c.get_deref(b"MarkInfo", d).ok())
        .and_then(|m| m.as_dict().ok())
        .and_then(|m| m.get(b"Marked").ok())
        .and_then(|v| v.as_bool().ok())
        .unwrap_or(false);
    let info = |k: &[u8]| {
        d.trailer
            .get_deref(b"Info", d)
            .ok()
            .and_then(|i| i.as_dict().ok())
            .and_then(|i| i.get(k).ok())
            .map(text_of)
            .filter(|s| !s.trim().is_empty())
    };
    let yes = |b: bool| if b { "yes" } else { "no" };
    let _ = writeln!(
        t,
        "Archive standard: {}",
        pdfa.unwrap_or_else(|| "none (not PDF/A)".into())
    );
    let _ = writeln!(t, "Fast web view (linearized): {}", yes(lin));
    let _ = writeln!(t, "Tagged for screen readers: {}", yes(tagged));
    let _ = writeln!(
        t,
        "Saved {} time{}{}",
        saves.max(1),
        if saves > 1 { "s" } else { "" },
        if saves > 1 {
            " (later saves are appended to the file)"
        } else {
            ""
        }
    );
    if let Some(p) = info(b"Producer") {
        let _ = writeln!(t, "Made by: {p}");
    }
    if let Some(c) = info(b"Creator") {
        let _ = writeln!(t, "Written in: {c}");
    }
    t
}

const META_KEYS: [(&[u8], &str); 8] = [
    (b"Title", "Title"),
    (b"Author", "Author"),
    (b"Subject", "Subject"),
    (b"Keywords", "Keywords"),
    (b"Creator", "Written in"),
    (b"Producer", "Made by"),
    (b"CreationDate", "Created"),
    (b"ModDate", "Changed"),
];

fn pdf_date(s: &str) -> String {
    let d: String = s.trim_start_matches("D:").chars().take(14).collect();
    if d.len() >= 8 && d.chars().all(|c| c.is_ascii_digit()) {
        let mut out = format!("{}-{}-{}", &d[0..4], &d[4..6], &d[6..8]);
        if d.len() >= 12 {
            let _ = write!(out, " {}:{}", &d[8..10], &d[10..12]);
        }
        out
    } else {
        s.to_string()
    }
}

fn info_dict(d: &Document) -> Dictionary {
    d.trailer
        .get_deref(b"Info", d)
        .ok()
        .and_then(|i| i.as_dict().ok())
        .cloned()
        .unwrap_or_default()
}

fn meta_text(d: &Document) -> String {
    let info = info_dict(d);
    let mut t = String::new();
    for (k, label) in META_KEYS {
        let v = info.get(k).map(text_of).unwrap_or_default();
        let v = if k.ends_with(b"Date") {
            pdf_date(&v)
        } else {
            v
        };
        let _ = writeln!(
            t,
            "{label}: {}",
            if v.trim().is_empty() { "—" } else { v.trim() }
        );
    }
    let other: Vec<String> = info
        .iter()
        .filter(|(k, _)| {
            !META_KEYS.iter().any(|(m, _)| m == &k.as_slice()) && k.as_slice() != b"Trapped"
        })
        .map(|(k, v)| format!("{}: {}", String::from_utf8_lossy(k), text_of(v)))
        .collect();
    for o in other {
        let _ = writeln!(t, "{o}");
    }
    if xmp(d).is_some() {
        t.push_str("\nIt also carries an XMP metadata block.\n");
    }
    t
}

fn set_meta(d: &mut Document, fields: [(&[u8], &str); 4]) -> Result<bool, Error> {
    let mut info = info_dict(d);
    let mut changed = false;
    for (k, v) in fields {
        let v = v.trim();
        if !v.is_empty() {
            info.set(k, pdf_string(v));
            changed = true;
        }
    }
    if changed {
        let id = d.add_object(info);
        d.trailer.set("Info", Object::Reference(id));
        // Readers prefer XMP over the Info entries; a stale copy would hide the new ones.
        d.catalog_mut().map_err(lo)?.remove(b"Metadata");
    }
    Ok(changed)
}

pub(crate) fn strip(d: &mut Document) -> Result<Vec<String>, Error> {
    let mut gone = Vec::new();
    let info = info_dict(d);
    for (k, v) in info.iter() {
        let v = text_of(v);
        if !v.trim().is_empty() {
            gone.push(format!("{}: {}", String::from_utf8_lossy(k), v.trim()));
        }
    }
    d.trailer.remove(b"Info");
    let mut xmp_n = 0;
    for o in d.objects.values_mut() {
        let dict = match o {
            Object::Dictionary(x) => x,
            Object::Stream(s) => &mut s.dict,
            _ => continue,
        };
        if dict.remove(b"Metadata").is_some() {
            xmp_n += 1;
        }
        dict.remove(b"PieceInfo");
    }
    if xmp_n > 0 {
        gone.push(format!(
            "{xmp_n} XMP metadata block{}",
            if xmp_n > 1 { "s" } else { "" }
        ));
    }
    Ok(gone)
}

pub(crate) fn kb(n: usize) -> String {
    if n >= 1 << 20 {
        format!("{:.1} MB", n as f64 / (1 << 20) as f64)
    } else {
        format!("{:.0} KB", (n as f64 / 1024.0).ceil())
    }
}

fn name_of(dict: &Dictionary, key: &[u8]) -> String {
    dict.get(key)
        .and_then(Object::as_name)
        .map(|n| String::from_utf8_lossy(n).into_owned())
        .unwrap_or_default()
}

fn structure(b: &[u8], d: &Document) -> String {
    let mut kinds: BTreeMap<String, usize> = BTreeMap::new();
    let (mut streams, mut bytes) = (0, 0);
    let mut filters: BTreeMap<String, usize> = BTreeMap::new();
    for o in d.objects.values() {
        let dict = match o {
            Object::Dictionary(x) => Some(x),
            Object::Stream(s) => {
                streams += 1;
                bytes += s.content.len();
                match s.dict.get(b"Filter") {
                    Ok(Object::Name(n)) => {
                        *filters
                            .entry(String::from_utf8_lossy(n).into_owned())
                            .or_default() += 1
                    }
                    Ok(Object::Array(a)) => {
                        for f in a {
                            if let Ok(n) = f.as_name() {
                                *filters
                                    .entry(String::from_utf8_lossy(n).into_owned())
                                    .or_default() += 1;
                            }
                        }
                    }
                    _ => *filters.entry("none".into()).or_default() += 1,
                }
                Some(&s.dict)
            }
            _ => None,
        };
        if let Some(x) = dict {
            let t = name_of(x, b"Type");
            let sub = name_of(x, b"Subtype");
            let k = match (t.as_str(), sub.as_str()) {
                ("XObject", s) | ("", s @ ("Image" | "Form")) => format!("{s} XObject"),
                ("Annot", s) => format!("{s} annotation"),
                ("", "") => continue,
                (t, _) => t.to_string(),
            };
            *kinds.entry(k).or_default() += 1;
        }
    }
    let mut t = format!(
        "{} objects, {} streams holding {}\n",
        d.objects.len(),
        streams,
        kb(bytes)
    );
    let _ = writeln!(t, "Pages: {}", d.get_pages().len());
    let xref_stream = crate::doc::find_bytes(b, b"/XRef").is_some();
    let _ = writeln!(
        t,
        "Cross-reference: {}",
        if xref_stream {
            "compressed stream (PDF 1.5+)"
        } else {
            "classic table"
        }
    );
    let _ = writeln!(
        t,
        "Saves in the file: {}",
        b.windows(5).filter(|w| w == b"%%EOF").count().max(1)
    );
    let outl = d.get_toc().map(|t| t.toc.len()).unwrap_or(0);
    let _ = writeln!(t, "Bookmarks: {outl}");
    let fields = d
        .catalog()
        .ok()
        .and_then(|c| c.get_deref(b"AcroForm", d).ok())
        .and_then(|f| f.as_dict().ok())
        .and_then(|f| f.get_deref(b"Fields", d).ok())
        .and_then(|f| f.as_array().ok())
        .map_or(0, |a| a.len());
    let _ = writeln!(t, "Form fields (top level): {fields}");
    let js = d
        .objects
        .values()
        .any(|o| matches!(o, Object::Dictionary(x) if x.has(b"JS")));
    let _ = writeln!(t, "JavaScript: {}", if js { "yes" } else { "none" });
    t.push_str("\nObjects by kind:\n");
    let mut k: Vec<_> = kinds.into_iter().collect();
    k.sort_by_key(|x| std::cmp::Reverse(x.1));
    for (name, n) in k {
        let _ = writeln!(t, "  {name}: {n}");
    }
    t.push_str("\nStream compression:\n");
    for (f, n) in filters {
        let _ = writeln!(t, "  {f}: {n}");
    }
    t
}

fn size_report(total: usize, d: &Document) -> String {
    let mut cat: BTreeMap<&str, usize> = BTreeMap::new();
    let mut images: Vec<(usize, i64, i64, String)> = Vec::new();
    let mut font_files: HashSet<ObjectId> = HashSet::new();
    for o in d.objects.values() {
        if let Object::Dictionary(x) = o
            && name_of(x, b"Type") == "FontDescriptor"
        {
            for k in [&b"FontFile"[..], b"FontFile2", b"FontFile3"] {
                if let Ok(r) = x.get(k).and_then(Object::as_reference) {
                    font_files.insert(r);
                }
            }
        }
    }
    for (id, o) in &d.objects {
        let Object::Stream(s) = o else { continue };
        let n = s.content.len();
        let key = if font_files.contains(id) {
            "Fonts"
        } else {
            match name_of(&s.dict, b"Subtype").as_str() {
                "Image" => {
                    let w = s.dict.get(b"Width").and_then(Object::as_i64).unwrap_or(0);
                    let h = s.dict.get(b"Height").and_then(Object::as_i64).unwrap_or(0);
                    images.push((n, w, h, name_of(&s.dict, b"Filter")));
                    "Pictures"
                }
                "Form" => "Page drawings",
                "XML" => "Metadata",
                _ => match name_of(&s.dict, b"Type").as_str() {
                    "XRef" | "ObjStm" => "File structure",
                    "EmbeddedFile" => "Attached files",
                    _ => "Page drawings",
                },
            }
        };
        *cat.entry(key).or_default() += n;
    }
    let counted: usize = cat.values().sum();
    *cat.entry("File structure").or_default() += total.saturating_sub(counted);
    let mut t = format!("{} in all, {} pages\n\n", kb(total), d.get_pages().len());
    let mut rows: Vec<_> = cat.into_iter().filter(|(_, n)| *n > 0).collect();
    rows.sort_by_key(|x| std::cmp::Reverse(x.1));
    for (k, n) in &rows {
        let _ = writeln!(
            t,
            "{k}: {} ({:.0}%)",
            kb(*n),
            *n as f64 * 100.0 / total.max(1) as f64
        );
    }
    if !images.is_empty() {
        images.sort_by_key(|x| std::cmp::Reverse(x.0));
        let _ = writeln!(t, "\n{} pictures. The largest:", images.len());
        for (n, w, h, f) in images.iter().take(8) {
            let kind = match f.as_str() {
                "DCTDecode" => "JPEG",
                "JPXDecode" => "JPEG 2000",
                "JBIG2Decode" | "CCITTFaxDecode" => "black and white scan",
                _ => "lossless",
            };
            let _ = writeln!(t, "  {} × {} px, {kind}: {}", w, h, kb(*n));
        }
    }
    let pics = rows
        .iter()
        .find(|(k, _)| *k == "Pictures")
        .map_or(0, |r| r.1);
    if pics * 2 > total {
        t.push_str("\nMost of the size is pictures: Compress PDF can shrink them.\n");
    }
    t
}

fn fonts(d: &Document) -> String {
    // name → (kind, embedded, subset, pages)
    let mut seen: BTreeMap<String, (String, bool, bool, Vec<usize>)> = BTreeMap::new();
    for (pno, (_, pid)) in d.get_pages().into_iter().enumerate() {
        let fonts = d.get_page_fonts(pid).unwrap_or_default();
        for (_, f) in fonts {
            let base = name_of(f, b"BaseFont");
            let mut kind = name_of(f, b"Subtype");
            let mut desc = f
                .get_deref(b"FontDescriptor", d)
                .ok()
                .and_then(|x| x.as_dict().ok());
            if kind == "Type0"
                && let Some(df) = f
                    .get_deref(b"DescendantFonts", d)
                    .ok()
                    .and_then(|a| a.as_array().ok())
                    .and_then(|a| a.first())
                    .and_then(|o| d.dereference(o).ok())
                    .and_then(|(_, o)| o.as_dict().ok())
            {
                kind = format!("Type0 / {}", name_of(df, b"Subtype"));
                desc = df
                    .get_deref(b"FontDescriptor", d)
                    .ok()
                    .and_then(|x| x.as_dict().ok());
            }
            let embedded = kind == "Type3"
                || desc.is_some_and(|x| {
                    x.has(b"FontFile") || x.has(b"FontFile2") || x.has(b"FontFile3")
                });
            let subset = base.len() > 7
                && base.as_bytes()[6] == b'+'
                && base[..6].chars().all(|c| c.is_ascii_uppercase());
            let clean = if subset {
                base[7..].to_string()
            } else if base.is_empty() {
                "(unnamed)".into()
            } else {
                base
            };
            let e = seen
                .entry(clean)
                .or_insert((kind, embedded, subset, vec![]));
            if e.3.last() != Some(&(pno + 1)) {
                e.3.push(pno + 1);
            }
        }
    }
    if seen.is_empty() {
        return "No fonts: the pages have no text (a scan, perhaps). OCR can add text.".into();
    }
    let missing = seen.values().filter(|v| !v.1).count();
    let mut t = format!(
        "{} font{}",
        seen.len(),
        if seen.len() == 1 { "" } else { "s" }
    );
    if missing > 0 {
        let _ = write!(
            t,
            ", {missing} not embedded (shown with a stand-in font on other computers)"
        );
    }
    t.push_str("\n\n");
    for (name, (kind, emb, sub, pages)) in seen {
        let state = match (emb, sub) {
            (true, true) => "embedded, subset",
            (true, false) => "embedded",
            _ => "not embedded",
        };
        let _ = writeln!(t, "{name}: {kind}, {state}, {}", page_list(&pages));
    }
    t
}

fn page_list(p: &[usize]) -> String {
    let mut parts = Vec::new();
    let mut i = 0;
    while i < p.len() {
        let mut j = i;
        while j + 1 < p.len() && p[j + 1] == p[j] + 1 {
            j += 1;
        }
        parts.push(if i == j {
            p[i].to_string()
        } else {
            format!("{}–{}", p[i], p[j])
        });
        i = j + 1;
    }
    format!(
        "page{} {}",
        if p.len() == 1 { "" } else { "s" },
        parts.join(", ")
    )
}

fn colors(d: &Document) -> String {
    let mut spaces: BTreeMap<String, usize> = BTreeMap::new();
    let mut spots: HashSet<String> = HashSet::new();
    let describe = |o: &Object, spots: &mut HashSet<String>| -> String {
        let o = d.dereference(o).map(|x| x.1).unwrap_or(o);
        match o {
            Object::Name(n) => String::from_utf8_lossy(n).into_owned(),
            Object::Array(a) => {
                let head = a
                    .first()
                    .and_then(|x| x.as_name().ok())
                    .map(|n| String::from_utf8_lossy(n).into_owned())
                    .unwrap_or_default();
                match head.as_str() {
                    "ICCBased" => {
                        let n = a
                            .get(1)
                            .and_then(|r| d.dereference(r).ok())
                            .and_then(|(_, s)| s.as_stream().ok())
                            .and_then(|s| s.dict.get(b"N").ok())
                            .and_then(|n| n.as_i64().ok())
                            .unwrap_or(0);
                        format!(
                            "ICC profile ({})",
                            match n {
                                1 => "gray",
                                4 => "CMYK",
                                _ => "RGB",
                            }
                        )
                    }
                    "Separation" => {
                        if let Some(n) = a.get(1).and_then(|x| x.as_name().ok()) {
                            spots.insert(String::from_utf8_lossy(n).into_owned());
                        }
                        "Separation (spot colour)".into()
                    }
                    "DeviceN" => "DeviceN (spot colours)".into(),
                    "Indexed" => "Indexed (palette)".into(),
                    h => h.to_string(),
                }
            }
            _ => "unknown".into(),
        }
    };
    let mut images = 0;
    for o in d.objects.values() {
        if let Object::Stream(s) = o
            && name_of(&s.dict, b"Subtype") == "Image"
        {
            images += 1;
            let k = match s.dict.get(b"ColorSpace") {
                Ok(cs) => describe(cs, &mut spots),
                Err(_)
                    if s.dict
                        .get(b"ImageMask")
                        .and_then(|m| m.as_bool())
                        .unwrap_or(false) =>
                {
                    "mask".into()
                }
                Err(_) => "set inside the image (JPEG 2000)".into(),
            };
            *spaces.entry(format!("Pictures in {k}")).or_default() += 1;
        }
    }
    // Colours set straight in the page drawing: rg/RG (RGB), k/K (CMYK), g/G (gray).
    let (mut rgb, mut cmyk, mut gray) = (0, 0, 0);
    for (_, pid) in d.get_pages() {
        let c = d.get_page_content(pid);
        if let Ok(ops) = lopdf::content::Content::decode(&c) {
            for op in ops.operations {
                match op.operator.as_str() {
                    "rg" | "RG" => rgb += 1,
                    "k" | "K" => cmyk += 1,
                    "g" | "G" => gray += 1,
                    _ => {}
                }
            }
        }
    }
    let intents: Vec<String> = d
        .catalog()
        .ok()
        .and_then(|c| c.get_deref(b"OutputIntents", d).ok())
        .and_then(|a| a.as_array().ok())
        .map(|a| {
            a.iter()
                .filter_map(|o| d.dereference(o).ok())
                .filter_map(|(_, o)| o.as_dict().ok())
                .map(|x| text_of(x.get(b"OutputConditionIdentifier").unwrap_or(&Object::Null)))
                .collect()
        })
        .unwrap_or_default();
    let mut t = String::new();
    let _ = writeln!(
        t,
        "Page drawing: {}",
        [(rgb, "RGB"), (cmyk, "CMYK"), (gray, "gray")]
            .iter()
            .filter(|(n, _)| *n > 0)
            .map(|(n, k)| format!("{k} ({n} uses)"))
            .collect::<Vec<_>>()
            .join(", ")
    );
    let _ = writeln!(t, "Pictures: {images}");
    for (k, n) in &spaces {
        let _ = writeln!(t, "  {k}: {n}");
    }
    if !spots.is_empty() {
        let mut s: Vec<_> = spots.into_iter().collect();
        s.sort();
        let _ = writeln!(t, "Spot colours: {}", s.join(", "));
    }
    if !intents.is_empty() {
        let _ = writeln!(
            t,
            "Output intent (printing condition): {}",
            intents.join(", ")
        );
    }
    if cmyk > 0 || spaces.keys().any(|k| k.contains("CMYK")) {
        t.push_str("\nIt uses CMYK, the colours of print.\n");
    } else {
        t.push_str("\nNo CMYK: everything is screen colour (RGB or gray). A print shop may ask for CMYK.\n");
    }
    t
}

fn attachments(d: &Document) -> Vec<(String, Vec<u8>)> {
    let mut out = Vec::new();
    let mut take = |spec: &Object| {
        let Some(fs) = d.dereference(spec).ok().and_then(|(_, o)| o.as_dict().ok()) else {
            return;
        };
        let name = fs
            .get(b"UF")
            .or_else(|_| fs.get(b"F"))
            .map(text_of)
            .unwrap_or_else(|_| "attachment".into());
        let Some(ef) = fs.get_deref(b"EF", d).ok().and_then(|e| e.as_dict().ok()) else {
            return;
        };
        let Some(s) = ef.get_deref(b"F", d).ok().and_then(|s| s.as_stream().ok()) else {
            return;
        };
        let bytes = s
            .decompressed_content()
            .unwrap_or_else(|_| s.content.clone());
        let base = name
            .rsplit(['/', '\\'])
            .next()
            .unwrap_or("attachment")
            .to_string();
        out.push((
            if base.is_empty() {
                "attachment".into()
            } else {
                base
            },
            bytes,
        ));
    };
    // The document's own list: a name tree of [name, filespec] pairs.
    fn walk(d: &Document, node: &Dictionary, depth: u32, f: &mut dyn FnMut(&Object)) {
        if depth > 32 {
            return;
        }
        if let Ok(a) = node.get_deref(b"Names", d).and_then(Object::as_array) {
            for pair in a.chunks(2) {
                if let [_, spec] = pair {
                    f(spec);
                }
            }
        }
        if let Ok(kids) = node.get_deref(b"Kids", d).and_then(Object::as_array) {
            for k in kids {
                if let Ok((_, Object::Dictionary(kd))) = d.dereference(k) {
                    walk(d, kd, depth + 1, f);
                }
            }
        }
    }
    if let Some(tree) = d
        .catalog()
        .ok()
        .and_then(|c| c.get_deref(b"Names", d).ok())
        .and_then(|n| n.as_dict().ok())
        .and_then(|n| n.get_deref(b"EmbeddedFiles", d).ok())
        .and_then(|e| e.as_dict().ok())
    {
        walk(d, tree, 0, &mut take);
    }
    // Files pinned to a page as annotations.
    for (_, pid) in d.get_pages() {
        for a in d.get_page_annotations(pid).unwrap_or_default() {
            if name_of(a, b"Subtype") == "FileAttachment"
                && let Ok(fs) = a.get(b"FS")
            {
                take(fs);
            }
        }
    }
    out
}

// ---------- the ops ----------

pub(crate) fn pdf_name(base: &str, suffix: &str) -> String {
    format!("{}{suffix}.pdf", stem(base))
}

/// One file in, its results out.
pub fn each(op: &Op, name: &str, b: &[u8]) -> Result<Out, Error> {
    let one = |d: &mut Document, suffix: &str| -> Result<Out, Error> {
        Ok(Out {
            files: vec![(pdf_name(name, suffix), save(d, None)?, PDF)],
            text: None,
        })
    };
    let text = |t: String| {
        Ok(Out {
            files: vec![],
            text: Some(t),
        })
    };
    match op {
        op if op.exports() => crate::pdfx::each(op, name, b),
        op if op.converts() => crate::pdfc::each(op, name, b),
        op if op.marks() => crate::pdfm::each(op, name, b),
        Op::ToPdf { .. } | Op::Book => crate::pdfin::each(op, name, b),
        Op::Describe
        | Op::Find { .. }
        | Op::Fill { .. }
        | Op::AddFields { .. }
        | Op::Draw { .. }
        | Op::Arrange { .. } => crate::pdfe::each(op, name, b),
        Op::Unlock { password } => {
            // lopdf opens files that only limit printing or copying by itself; they count as locked too.
            let was = Document::load_mem(b)
                .map(|d| d.is_encrypted() || d.was_encrypted())
                .unwrap_or(true);
            let mut d = load(b, password)?;
            if !was {
                return user("This PDF isn't locked.");
            }
            one(&mut d, "-unlocked")
        }
        Op::Protect {
            password,
            user: u,
            owner,
            allow,
        } => {
            let mut d = load(b, password)?;
            if u.is_empty() && owner.is_empty() && allow.len() >= 5 {
                return user("Type a password, or switch off something people may do.");
            }
            let all = allow.len() >= 5;
            let perms = if all {
                Permissions::all()
            } else {
                permissions(allow)
            };
            let bytes = save(&mut d, Some((u, owner, perms)))?;
            Ok(Out {
                files: vec![(pdf_name(name, "-protected"), bytes, PDF)],
                text: None,
            })
        }
        _ => {
            let mut d = load(b, "")?;
            let n = d.get_pages().len();
            match op {
                Op::Pages {
                    pages,
                    suffix,
                    rest,
                } => {
                    let mut picks = parse_pages(pages, n)?;
                    if *rest {
                        let listed: HashSet<usize> = picks.iter().copied().collect();
                        picks.extend((0..n).filter(|i| !listed.contains(i)));
                    }
                    keep(&mut d, &picks)?;
                    one(&mut d, if suffix.is_empty() { "-pages" } else { suffix })
                }
                Op::Delete { pages } => {
                    let gone: HashSet<usize> = parse_pages(pages, n)?.into_iter().collect();
                    let picks: Vec<usize> = (0..n).filter(|i| !gone.contains(i)).collect();
                    if picks.is_empty() {
                        return user("That's every page. A PDF needs at least one.");
                    }
                    keep(&mut d, &picks)?;
                    one(&mut d, "-trimmed")
                }
                Op::Duplicate { pages, times } => {
                    let dup: HashSet<usize> = parse_pages(pages, n)?.into_iter().collect();
                    let times = (*times).clamp(1, 50) as usize;
                    let picks: Vec<usize> = (0..n)
                        .flat_map(|i| {
                            std::iter::repeat_n(i, if dup.contains(&i) { times + 1 } else { 1 })
                        })
                        .collect();
                    keep(&mut d, &picks)?;
                    one(&mut d, "-copies")
                }
                Op::Split {
                    mode,
                    ranges,
                    every,
                    mb,
                } => split(&d, name, n, mode, ranges, *every, *mb),
                Op::Rotate { pages, angle } => {
                    if angle.rem_euclid(90) != 0 {
                        return user("Turn by 90, 180 or 270 degrees.");
                    }
                    let picks = parse_pages(pages, n)?;
                    let (_, ids) = flatten(&mut d)?;
                    for i in picks.into_iter().collect::<HashSet<_>>() {
                        let r = (rotation(&d, ids[i]) + *angle as i64).rem_euclid(360);
                        d.get_dictionary_mut(ids[i]).map_err(lo)?.set("Rotate", r);
                    }
                    one(&mut d, "-rotated")
                }
                Op::Crop {
                    pages,
                    top,
                    right,
                    bottom,
                    left,
                } => {
                    let picks = parse_pages(pages, n)?;
                    crop(&mut d, &picks, [*top, *right, *bottom, *left])?;
                    one(&mut d, "-cropped")
                }
                Op::Margins {
                    pages,
                    top,
                    right,
                    bottom,
                    left,
                } => {
                    let picks = parse_pages(pages, n)?;
                    margins(&mut d, &picks, [*top, *right, *bottom, *left])?;
                    one(&mut d, "-margins")
                }
                Op::Resize { size, orient } => {
                    resize(&mut d, size, orient)?;
                    one(&mut d, &format!("-{size}"))
                }
                Op::Nup { per, size, border } => {
                    nup(&mut d, *per, size, *border)?;
                    one(&mut d, &format!("-{per}up"))
                }
                Op::Booklet { size } => {
                    booklet(&mut d, size)?;
                    one(&mut d, "-booklet")
                }
                Op::Count => text(format!("{n} page{}", if n == 1 { "" } else { "s" })),
                Op::Sizes => text(sizes(&d)),
                Op::Version => text(version(b, &d)),
                Op::Structure => text(structure(b, &d)),
                Op::SizeReport => text(size_report(b.len(), &d)),
                Op::Fonts => text(fonts(&d)),
                Op::Colors => text(colors(&d)),
                Op::Attachments => {
                    let files = attachments(&d);
                    if files.is_empty() {
                        return user("This PDF has no attached files.");
                    }
                    let mut seen = HashSet::new();
                    let files: Vec<Part> = files
                        .into_iter()
                        .map(|(n, b)| {
                            (
                                crate::archive::unique_name(&n, &mut seen),
                                b,
                                "application/octet-stream",
                            )
                        })
                        .collect();
                    let t = format!(
                        "{} attached file{}",
                        files.len(),
                        if files.len() == 1 { "" } else { "s" }
                    );
                    Ok(Out {
                        files,
                        text: Some(t),
                    })
                }
                Op::Meta {
                    title,
                    author,
                    subject,
                    keywords,
                } => {
                    let before = meta_text(&d);
                    if set_meta(
                        &mut d,
                        [
                            (&b"Title"[..], title.as_str()),
                            (&b"Author"[..], author.as_str()),
                            (&b"Subject"[..], subject.as_str()),
                            (&b"Keywords"[..], keywords.as_str()),
                        ],
                    )? {
                        let after = meta_text(&d);
                        Ok(Out {
                            files: vec![(pdf_name(name, ""), save(&mut d, None)?, PDF)],
                            text: Some(format!("{after}\nBefore:\n{before}")),
                        })
                    } else {
                        text(before)
                    }
                }
                Op::Strip => {
                    let gone = strip(&mut d)?;
                    let t = if gone.is_empty() {
                        "There was no metadata to remove; the copy is saved anyway.".to_string()
                    } else {
                        format!("Removed:\n{}", gone.join("\n"))
                    };
                    Ok(Out {
                        files: vec![(pdf_name(name, "-clean"), save(&mut d, None)?, PDF)],
                        text: Some(t),
                    })
                }
                _ => unreachable!("handled above or in combine"),
            }
        }
    }
}

fn split(
    d: &Document,
    name: &str,
    n: usize,
    mode: &str,
    ranges: &str,
    every: u32,
    mb: f32,
) -> Result<Out, Error> {
    let groups: Vec<(String, Vec<usize>)> = match mode {
        "ranges" => {
            let mut g = Vec::new();
            for part in ranges
                .split([',', ';'])
                .map(str::trim)
                .filter(|p| !p.is_empty())
            {
                g.push((part.replace(' ', ""), parse_pages(part, n)?));
            }
            if g.is_empty() {
                return user("Write the parts, like 1-3, 4-10.");
            }
            g
        }
        "every" => {
            let k = (every.max(1) as usize).min(n);
            (0..n)
                .step_by(k)
                .map(|s| {
                    let e = (s + k).min(n);
                    (
                        if e - s == 1 {
                            format!("{}", s + 1)
                        } else {
                            format!("{}-{}", s + 1, e)
                        },
                        (s..e).collect(),
                    )
                })
                .collect()
        }
        "bookmarks" => {
            let toc = d.get_toc().map(|t| t.toc).unwrap_or_default();
            let mut starts: Vec<(usize, String)> = toc
                .into_iter()
                .filter(|t| t.level == 1 && t.page >= 1 && t.page <= n)
                .map(|t| (t.page - 1, t.title))
                .collect();
            starts.sort_by_key(|s| s.0);
            starts.dedup_by_key(|s| s.0);
            if starts.is_empty() {
                return user(
                    "This PDF has no bookmarks to split by. Split by page ranges instead.",
                );
            }
            if starts[0].0 > 0 {
                starts.insert(0, (0, "start".into()));
            }
            (0..starts.len())
                .map(|i| {
                    let end = starts.get(i + 1).map_or(n, |s| s.0);
                    (safe(&starts[i].1), (starts[i].0..end).collect())
                })
                .collect()
        }
        "size" => {
            if mb.is_nan() || mb <= 0.0 {
                return user("Give the most each part may weigh, in MB.");
            }
            size_groups(d, n, (mb * 1024.0 * 1024.0) as usize)
        }
        _ => return Err(Error::Engine(format!("split mode {mode}"))),
    };
    let w = groups.len().to_string().len();
    let mut files = Vec::new();
    for (k, (label, picks)) in groups.iter().enumerate() {
        files.push((
            format!("{}-{:0w$}-{label}.pdf", stem(name), k + 1),
            extract(d, picks)?,
            PDF,
        ));
    }
    let mut t = format!("{} parts\n", files.len());
    for (f, b, _) in &files {
        let _ = writeln!(t, "{f}: {}", kb(b.len()));
    }
    if mode == "size" {
        let over = files
            .iter()
            .filter(|f| f.1.len() as f32 > mb * 1024.0 * 1024.0)
            .count();
        if over > 0 {
            let _ = writeln!(
                t,
                "\n{over} part{} still over {mb} MB: a single page there is that big. Compress PDF can help.",
                if over == 1 { " is" } else { "s are" }
            );
        }
    }
    Ok(Out {
        files,
        text: Some(t),
    })
}

fn safe(s: &str) -> String {
    let t: String = s
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' {
                c
            } else {
                ' '
            }
        })
        .collect();
    let t = t.split_whitespace().collect::<Vec<_>>().join(" ");
    let t: String = t.chars().take(40).collect();
    if t.is_empty() { "part".into() } else { t }
}

/// Pages into parts under `limit` bytes, by what each page draws with (shared pictures and fonts counted once a part).
fn size_groups(d: &Document, n: usize, limit: usize) -> Vec<(String, Vec<usize>)> {
    let ids: Vec<ObjectId> = d.get_pages().values().copied().collect();
    let mut groups = Vec::new();
    let mut cur: Vec<usize> = Vec::new();
    let mut used: HashSet<ObjectId> = HashSet::new();
    let mut size = 2000;
    for (i, &id) in ids.iter().enumerate() {
        let mut mine = HashSet::new();
        reach(d, &Object::Reference(id), &mut mine, 0);
        let add: usize = mine
            .difference(&used)
            .map(|o| {
                d.get_object(*o).map_or(0, |x| match x {
                    Object::Stream(s) => s.content.len() + 64,
                    _ => 64,
                })
            })
            .sum();
        if !cur.is_empty() && size + add > limit {
            groups.push(std::mem::take(&mut cur));
            used.clear();
            size = 2000;
            reach(d, &Object::Reference(id), &mut used, 0);
            size += mine
                .iter()
                .map(|o| {
                    d.get_object(*o).map_or(0, |x| match x {
                        Object::Stream(s) => s.content.len() + 64,
                        _ => 64,
                    })
                })
                .sum::<usize>();
        } else {
            used.extend(mine);
            size += add;
        }
        cur.push(i);
    }
    if !cur.is_empty() {
        groups.push(cur);
    }
    let _ = n;
    groups
        .into_iter()
        .map(|g| {
            (
                if g.len() == 1 {
                    format!("{}", g[0] + 1)
                } else {
                    format!("{}-{}", g[0] + 1, g[g.len() - 1] + 1)
                },
                g,
            )
        })
        .collect()
}

/// Every object a page uses, not following /Parent or links to other pages.
fn reach(d: &Document, o: &Object, out: &mut HashSet<ObjectId>, depth: u32) {
    if depth > 64 {
        return;
    }
    match o {
        Object::Reference(r) => {
            if !out.insert(*r) {
                return;
            }
            if let Ok(x) = d.get_object(*r) {
                if depth > 0
                    && matches!(x, Object::Dictionary(dd) if name_of(dd, b"Type") == "Page")
                {
                    out.remove(r);
                    return;
                }
                reach(d, x, out, depth + 1);
            }
        }
        Object::Array(a) => a.iter().for_each(|x| reach(d, x, out, depth + 1)),
        Object::Dictionary(x) => x
            .iter()
            .filter(|(k, _)| k.as_slice() != b"Parent" && k.as_slice() != b"P")
            .for_each(|(_, v)| reach(d, v, out, depth + 1)),
        Object::Stream(s) => s.dict.iter().for_each(|(_, v)| reach(d, v, out, depth + 1)),
        _ => {}
    }
}

/// (file, page) pairs, both from 0.
type Slots = Vec<(usize, usize)>;

/// All the files together into one result.
pub fn combine(
    op: &Op,
    files: Vec<(String, Vec<u8>)>,
    mut tick: impl FnMut(usize),
) -> Result<Out, Error> {
    if files.is_empty() {
        return user("Pick a PDF.");
    }
    match op {
        Op::Bates { .. } | Op::Overlay { .. } | Op::Compare => {
            crate::pdfm::combine(op, files, tick)
        }
        Op::MailMerge { .. } => crate::pdfe::combine(op, files, tick),
        Op::Merge { name, bookmarks } => {
            if files.len() < 2 {
                return user("Pick two or more PDFs to merge.");
            }
            let (mut d, root) = blank_doc("1.4");
            let mut kids = Vec::new();
            let mut marks = Vec::new();
            for (i, (fname, b)) in files.into_iter().enumerate() {
                // One source in memory at a time; the merged copy grows as each is added.
                let src = load(&b, "").map_err(|e| match e {
                    Error::User(m) => Error::User(format!("{fname}: {m}")),
                    e => e,
                })?;
                drop(b);
                if src.version > d.version {
                    d.version = src.version.clone();
                }
                let mut c = Copier::new(&src);
                let ids: Vec<ObjectId> = src.get_pages().values().copied().collect();
                for &id in &ids {
                    c.map.entry(id).or_insert_with(|| d.new_object_id());
                }
                for (k, &id) in ids.iter().enumerate() {
                    let p = c.page(&mut d, id, root)?;
                    if k == 0 {
                        marks.push((stem(&fname).to_string(), p));
                    }
                    kids.push(p);
                }
                c.fields(&mut d)?;
                tick(i);
            }
            set_kids(&mut d, root, &kids)?;
            if *bookmarks {
                outline(&mut d, &marks)?;
            }
            let n = kids.len();
            Ok(Out {
                files: vec![(format!("{name}.pdf"), save(&mut d, None)?, PDF)],
                text: Some(format!("{n} pages")),
            })
        }
        Op::Interleave { name, reverse } => {
            let docs: Vec<Document> = files
                .iter()
                .map(|(_, b)| load(b, ""))
                .collect::<Result<_, _>>()?;
            let (fronts, backs): (Slots, Slots) = match docs.len() {
                1 => {
                    let n = docs[0].get_pages().len();
                    if n % 2 == 1 {
                        return user(format!(
                            "One file must hold all fronts then all backs, so an even number of pages; this one has {n}. Or pick the fronts and the backs as two files."
                        ));
                    }
                    (
                        (0..n / 2).map(|i| (0, i)).collect(),
                        (n / 2..n).map(|i| (0, i)).collect(),
                    )
                }
                2 => (
                    (0..docs[0].get_pages().len()).map(|i| (0, i)).collect(),
                    (0..docs[1].get_pages().len()).map(|i| (1, i)).collect(),
                ),
                _ => return user("Pick the fronts and the backs: two PDFs, or one with both."),
            };
            let backs: Vec<(usize, usize)> = if *reverse {
                backs.into_iter().rev().collect()
            } else {
                backs
            };
            let mut order = Vec::new();
            for i in 0..fronts.len().max(backs.len()) {
                order.extend(fronts.get(i));
                order.extend(backs.get(i));
            }
            let (mut d, root) = blank_doc(&docs[0].version);
            let mut copiers: Vec<Copier> = docs.iter().map(Copier::new).collect();
            let ids: Vec<Vec<ObjectId>> = docs
                .iter()
                .map(|x| x.get_pages().values().copied().collect())
                .collect();
            for &(f, i) in &order {
                copiers[f]
                    .map
                    .entry(ids[f][i])
                    .or_insert_with(|| d.new_object_id());
            }
            let mut kids = Vec::new();
            for &(f, i) in &order {
                kids.push(copiers[f].page(&mut d, ids[f][i], root)?);
            }
            set_kids(&mut d, root, &kids)?;
            tick(0);
            let note = if fronts.len() != backs.len() {
                format!(
                    "{} fronts but {} backs: the extra pages are at the end.\n",
                    fronts.len(),
                    backs.len()
                )
            } else {
                String::new()
            };
            Ok(Out {
                files: vec![(format!("{name}.pdf"), save(&mut d, None)?, PDF)],
                text: Some(format!("{note}{} pages", kids.len())),
            })
        }
        Op::Insert { after, blank } => {
            let mut d = load(&files[0].1, "")?;
            let (root, mut ids) = flatten(&mut d)?;
            let at = (*after as usize).min(ids.len());
            let new: Vec<ObjectId> = if files.len() >= 2 {
                let src = load(&files[1].1, "")?;
                let mut c = Copier::new(&src);
                let sids: Vec<ObjectId> = src.get_pages().values().copied().collect();
                for &id in &sids {
                    c.map.entry(id).or_insert_with(|| d.new_object_id());
                }
                let v = sids
                    .iter()
                    .map(|&id| c.page(&mut d, id, root))
                    .collect::<Result<Vec<_>, _>>()?;
                c.fields(&mut d)?;
                v
            } else {
                if *blank == 0 {
                    return user("Add at least one blank page, or pick a second PDF to put in.");
                }
                let like = ids[at.saturating_sub(1)];
                (0..(*blank).min(500))
                    .map(|_| blank_page(&mut d, like))
                    .collect()
            };
            let added = new.len();
            ids.splice(at..at, new);
            set_kids(&mut d, root, &ids)?;
            tick(0);
            let where_ = if at == 0 {
                "at the start".to_string()
            } else {
                format!("after page {at}")
            };
            Ok(Out {
                files: vec![(pdf_name(&files[0].0, "-inserted"), save(&mut d, None)?, PDF)],
                text: Some(format!(
                    "{added} page{} added {where_}",
                    if added == 1 { "" } else { "s" }
                )),
            })
        }
        _ => Err(Error::Engine("not a combining op".into())),
    }
}

// ---------- PDFium ----------

/// PDFium, bound once: $PDFIUM_DYLIB when set (tests), else the library shipped beside the app.
pub fn pdfium() -> Result<&'static pdfium_render::prelude::Pdfium, Error> {
    use pdfium_render::prelude::Pdfium;
    static P: OnceLock<Result<Pdfium, String>> = OnceLock::new();
    P.get_or_init(|| {
        let path = match std::env::var_os("PDFIUM_DYLIB") {
            Some(p) => std::path::PathBuf::from(p),
            None if cfg!(target_os = "android") => "libpdfium.so".into(),
            None => std::env::current_exe()
                .ok()
                .and_then(|e| e.parent().map(Pdfium::pdfium_platform_library_name_at_path))
                .unwrap_or_else(|| Pdfium::pdfium_platform_library_name().into()),
        };
        Pdfium::bind_to_library(&path)
            .map(Pdfium::new)
            .map_err(|e| format!("{e:?} ({})", path.display()))
    })
    .as_ref()
    .map_err(|e| Error::Engine(format!("the PDF reader didn't load: {e}")))
}

pub(crate) fn pdfium_err(e: pdfium_render::prelude::PdfiumError) -> Error {
    use pdfium_render::prelude::{PdfiumError, PdfiumInternalError};
    match e {
        PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::PasswordError) => {
            Error::User("This PDF is locked with a password. Open it with Unlock PDF first.".into())
        }
        PdfiumError::PdfiumLibraryInternalError(
            PdfiumInternalError::FormatError | PdfiumInternalError::FileError,
        ) => Error::User("This PDF is damaged and can't be read. Try Repair PDF.".into()),
        e => Error::Engine(format!("PDF reader: {e:?}")),
    }
}

/// Opens with PDFium, checking it's a PDF first.
pub fn with_pdfium<T>(
    b: &[u8],
    password: &str,
    f: impl FnOnce(&pdfium_render::prelude::PdfDocument) -> Result<T, Error>,
) -> Result<T, Error> {
    if b.is_empty() {
        return user("This file is empty.");
    }
    if crate::doc::find_bytes(&b[..b.len().min(1024)], b"%PDF").is_none() {
        return user("This isn't a PDF.");
    }
    let p = pdfium()?;
    let pw = (!password.is_empty()).then_some(password);
    let doc = p.load_pdf_from_byte_slice(b, pw).map_err(pdfium_err)?;
    f(&doc)
}

/// Page count and each page's text, as PDFium reads them.
pub fn texts(b: &[u8], password: &str) -> Result<Vec<String>, Error> {
    // Every character in order: pdfium-render's `all()` clips to the page's turned size and drops text on rotated pages.
    with_pdfium(b, password, |doc| {
        doc.pages()
            .iter()
            .map(|p| {
                p.text()
                    .map(|t| {
                        t.chars()
                            .iter()
                            .filter_map(|c| c.unicode_char())
                            .collect::<String>()
                            .replace("\r\n", "\n")
                    })
                    .map_err(pdfium_err)
            })
            .collect()
    })
}

/// One page (from 0) drawn `width` pixels wide on white.
pub fn render(
    b: &[u8],
    password: &str,
    page: usize,
    width: u32,
) -> Result<image::RgbaImage, Error> {
    use pdfium_render::prelude::PdfRenderConfig;
    with_pdfium(b, password, |doc| {
        let p = doc.pages().get(page as _).map_err(pdfium_err)?;
        let cfg = PdfRenderConfig::new()
            .set_target_width(width.clamp(16, 10_000) as _)
            .set_maximum_height(14_000)
            .render_form_data(true);
        let bmp = p.render_with_config(&cfg).map_err(pdfium_err)?;
        Ok(bmp.as_image().map_err(pdfium_err)?.to_rgba8())
    })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// A small PDF made with our own writer: `n` pages, page k saying "Page k".
    pub(crate) fn sample(n: usize) -> Vec<u8> {
        let blocks: Vec<serde_json::Value> = (1..=n)
            .flat_map(|k| {
                let mut v = vec![
                    serde_json::json!({"type": "text", "text": format!("Page {k}"), "size": 28}),
                ];
                if k < n {
                    v.push(serde_json::json!({"type": "break"}));
                }
                v
            })
            .collect();
        let d: crate::doc::Doc =
            serde_json::from_value(serde_json::json!({"blocks": blocks})).unwrap();
        crate::doc::render(&d).unwrap()
    }

    fn pages_text(b: &[u8]) -> Vec<String> {
        texts(b, "")
            .unwrap()
            .into_iter()
            .map(|t| t.trim().to_string())
            .collect()
    }

    fn reopen(b: &[u8]) -> Document {
        Document::load_mem(b).expect("lopdf re-opens it")
    }

    #[test]
    fn page_ranges_read_like_people_write_them() {
        assert_eq!(parse_pages("1-3, 5", 6).unwrap(), vec![0, 1, 2, 4]);
        assert_eq!(parse_pages("5-", 6).unwrap(), vec![4, 5]);
        assert_eq!(parse_pages("3–1", 6).unwrap(), vec![2, 1, 0]);
        assert_eq!(parse_pages("even", 5).unwrap(), vec![1, 3]);
        assert_eq!(parse_pages("2-last", 3).unwrap(), vec![1, 2]);
        assert!(matches!(parse_pages("9", 3), Err(Error::User(m)) if m.contains("no page 9")));
        assert!(matches!(parse_pages("a-b", 3), Err(Error::User(_))));
    }

    #[test]
    fn pages_ops_keep_the_right_pages() {
        let b = sample(5);
        let run = |op: serde_json::Value| {
            each(&serde_json::from_value(op).unwrap(), "s.pdf", &b)
                .unwrap()
                .files
                .remove(0)
                .1
        };
        let o = run(serde_json::json!({"op": "pages", "pages": "4, 2"}));
        assert_eq!(pages_text(&o), ["Page 4", "Page 2"]);
        assert_eq!(reopen(&o).get_pages().len(), 2);
        let o = run(serde_json::json!({"op": "delete", "pages": "1-2"}));
        assert_eq!(pages_text(&o), ["Page 3", "Page 4", "Page 5"]);
        let o = run(serde_json::json!({"op": "pages", "pages": "3, 1", "rest": true}));
        assert_eq!(
            pages_text(&o),
            ["Page 3", "Page 1", "Page 2", "Page 4", "Page 5"]
        );
        let o = run(serde_json::json!({"op": "pages", "pages": "reverse"}));
        assert_eq!(pages_text(&o)[0], "Page 5");
        let o = run(serde_json::json!({"op": "duplicate", "pages": "2", "times": 2}));
        assert_eq!(
            pages_text(&o),
            [
                "Page 1", "Page 2", "Page 2", "Page 2", "Page 3", "Page 4", "Page 5"
            ]
        );
        // Deleting keeps the file small: the dropped pages' drawings go too.
        let o = run(serde_json::json!({"op": "pages", "pages": "1"}));
        assert!(o.len() < b.len(), "{} vs {}", o.len(), b.len());
        assert!(matches!(
            each(
                &serde_json::from_value(serde_json::json!({"op": "delete", "pages": "all"}))
                    .unwrap(),
                "s.pdf",
                &b
            ),
            Err(Error::User(_))
        ));
    }

    #[test]
    fn split_merge_and_interleave() {
        let b = sample(5);
        let op: Op =
            serde_json::from_value(serde_json::json!({"op": "split", "mode": "every", "every": 2}))
                .unwrap();
        let out = each(&op, "s.pdf", &b).unwrap();
        assert_eq!(
            out.files.iter().map(|f| f.0.as_str()).collect::<Vec<_>>(),
            ["s-1-1-2.pdf", "s-2-3-4.pdf", "s-3-5.pdf"]
        );
        assert_eq!(pages_text(&out.files[2].1), ["Page 5"]);
        let parts: Vec<(String, Vec<u8>)> = out.files.into_iter().map(|f| (f.0, f.1)).collect();
        let op: Op = serde_json::from_value(
            serde_json::json!({"op": "merge", "name": "all", "bookmarks": true}),
        )
        .unwrap();
        let m = combine(&op, parts, |_| {}).unwrap();
        let merged = &m.files[0].1;
        assert_eq!(
            pages_text(merged),
            ["Page 1", "Page 2", "Page 3", "Page 4", "Page 5"]
        );
        let toc = reopen(merged).get_toc().unwrap().toc;
        assert_eq!(
            toc.iter()
                .map(|t| (t.title.as_str(), t.page))
                .collect::<Vec<_>>(),
            [("s-1-1-2", 1), ("s-2-3-4", 3), ("s-3-5", 5)]
        );
        // Fronts 1,3,5 and backs scanned last-first: 6,4,2.
        let fronts = each(
            &serde_json::from_value(serde_json::json!({"op": "pages", "pages": "1,3,5"})).unwrap(),
            "f.pdf",
            &sample(6),
        )
        .unwrap()
        .files
        .remove(0)
        .1;
        let backs = each(
            &serde_json::from_value(serde_json::json!({"op": "pages", "pages": "6,4,2"})).unwrap(),
            "b.pdf",
            &sample(6),
        )
        .unwrap()
        .files
        .remove(0)
        .1;
        let op: Op = serde_json::from_value(
            serde_json::json!({"op": "interleave", "name": "both", "reverse": true}),
        )
        .unwrap();
        let o = combine(
            &op,
            vec![("f.pdf".into(), fronts), ("b.pdf".into(), backs)],
            |_| {},
        )
        .unwrap();
        assert_eq!(
            pages_text(&o.files[0].1),
            (1..=6).map(|k| format!("Page {k}")).collect::<Vec<_>>()
        );
    }

    #[test]
    fn rotate_crop_margins_resize() {
        let b = sample(2);
        let run = |op: serde_json::Value| {
            each(&serde_json::from_value(op).unwrap(), "s.pdf", &b)
                .unwrap()
                .files
                .remove(0)
                .1
        };
        let o = run(serde_json::json!({"op": "rotate", "pages": "2", "angle": 90}));
        let d = reopen(&o);
        let ids: Vec<ObjectId> = d.get_pages().values().copied().collect();
        assert_eq!((rotation(&d, ids[0]), rotation(&d, ids[1])), (0, 90));
        let (w, h) = seen_size(&d, ids[1]);
        assert!(w > h, "a turned A4 page is seen sideways");
        let o = run(
            serde_json::json!({"op": "crop", "pages": "all", "top": 10, "right": 10, "bottom": 10, "left": 10}),
        );
        let d = reopen(&o);
        let (w, h) = seen_size(&d, *d.get_pages().values().next().unwrap());
        assert!(
            ((w / MM) - 190.0).abs() < 0.5 && ((h / MM) - 277.0).abs() < 0.5,
            "{w} {h}"
        );
        let o = run(
            serde_json::json!({"op": "margins", "pages": "1", "top": 20, "right": 0, "bottom": 0, "left": 0}),
        );
        let d = reopen(&o);
        let (_, h) = seen_size(&d, *d.get_pages().values().next().unwrap());
        assert!(((h / MM) - 317.0).abs() < 0.5);
        let o = run(serde_json::json!({"op": "resize", "size": "a5", "orient": "auto"}));
        let d = reopen(&o);
        let (w, h) = seen_size(&d, *d.get_pages().values().next().unwrap());
        assert!(((w / MM) - 148.0).abs() < 0.5 && ((h / MM) - 210.0).abs() < 0.5);
        assert_eq!(pages_text(&o)[0], "Page 1", "the text survives the scaling");
        let img = render(&o, "", 0, 300).unwrap();
        assert!(img.pixels().any(|p| p[0] < 128), "the page still draws");
    }

    #[test]
    fn nup_and_booklet_draw_the_pages() {
        let b = sample(5);
        let run = |op: serde_json::Value| {
            each(&serde_json::from_value(op).unwrap(), "s.pdf", &b)
                .unwrap()
                .files
                .remove(0)
                .1
        };
        let o = run(serde_json::json!({"op": "nup", "per": 4, "size": "a4", "border": true}));
        let t = pages_text(&o);
        assert_eq!(t.len(), 2);
        assert!(
            t[0].contains("Page 1") && t[0].contains("Page 4") && t[1].contains("Page 5"),
            "{t:?}"
        );
        let o = run(serde_json::json!({"op": "booklet", "size": "same"}));
        let t = pages_text(&o);
        // 5 pages pad to 8: sheet 1 front 8|1, back 2|7; sheet 2 front 6|3, back 4|5.
        assert_eq!(t.len(), 4);
        assert_eq!(t[0], "Page 1");
        assert!(
            t[1].contains("Page 2")
                && t[2].contains("Page 3")
                && t[3].contains("Page 4")
                && t[3].contains("Page 5"),
            "{t:?}"
        );
    }

    #[test]
    fn insert_blank_and_from_another_pdf() {
        let op: Op =
            serde_json::from_value(serde_json::json!({"op": "insert", "after": 1, "blank": 2}))
                .unwrap();
        let o = combine(&op, vec![("a.pdf".into(), sample(2))], |_| {}).unwrap();
        assert_eq!(pages_text(&o.files[0].1), ["Page 1", "", "", "Page 2"]);
        let op: Op =
            serde_json::from_value(serde_json::json!({"op": "insert", "after": 0})).unwrap();
        let o = combine(
            &op,
            vec![("a.pdf".into(), sample(1)), ("b.pdf".into(), sample(2))],
            |_| {},
        )
        .unwrap();
        assert_eq!(pages_text(&o.files[0].1), ["Page 1", "Page 2", "Page 1"]);
    }

    #[test]
    fn passwords_round_trip() {
        let b = sample(1);
        let op: Op = serde_json::from_value(
            serde_json::json!({"op": "protect", "user": "s3cret", "allow": []}),
        )
        .unwrap();
        let locked = each(&op, "s.pdf", &b).unwrap().files.remove(0).1;
        assert!(matches!(texts(&locked, ""), Err(Error::User(m)) if m.contains("locked")));
        assert_eq!(texts(&locked, "s3cret").unwrap()[0].trim(), "Page 1");
        assert!(matches!(load(&locked, "nope"), Err(Error::User(m)) if m.contains("isn't right")));
        let op: Op =
            serde_json::from_value(serde_json::json!({"op": "unlock", "password": "s3cret"}))
                .unwrap();
        let open = each(&op, "s.pdf", &locked).unwrap().files.remove(0).1;
        assert_eq!(pages_text(&open), ["Page 1"]);
        assert!(!reopen(&open).is_encrypted());
        // Limits only: opens without a password, but says what's allowed.
        let op: Op = serde_json::from_value(
            serde_json::json!({"op": "protect", "owner": "boss", "allow": ["print"]}),
        )
        .unwrap();
        let limited = each(&op, "s.pdf", &b).unwrap().files.remove(0).1;
        assert_eq!(texts(&limited, "").unwrap()[0].trim(), "Page 1");
        assert!(reopen(&limited).was_encrypted());
        let op: Op =
            serde_json::from_value(serde_json::json!({"op": "unlock", "password": ""})).unwrap();
        let freed = each(&op, "s.pdf", &limited).unwrap().files.remove(0).1;
        assert!(!reopen(&freed).was_encrypted());
    }

    #[test]
    fn reports_read_the_file() {
        let b = sample(3);
        let t = |op: serde_json::Value| {
            each(&serde_json::from_value(op).unwrap(), "s.pdf", &b)
                .unwrap()
                .text
                .unwrap()
        };
        assert_eq!(t(serde_json::json!({"op": "count"})), "3 pages");
        assert!(
            t(serde_json::json!({"op": "sizes"}))
                .starts_with("Pages 1–3: A4 portrait, 210 × 297 mm")
        );
        assert!(t(serde_json::json!({"op": "version"})).starts_with("PDF version 1."));
        assert!(t(serde_json::json!({"op": "fonts"})).contains("Inter"));
        assert!(t(serde_json::json!({"op": "structure"})).contains("Pages: 3"));
        assert!(t(serde_json::json!({"op": "sizeReport"})).contains("Fonts:"));
        assert!(t(serde_json::json!({"op": "colors"})).contains("Page drawing"));
        let o = each(
            &serde_json::from_value(
                serde_json::json!({"op": "meta", "title": "Report", "author": "Asha"}),
            )
            .unwrap(),
            "s.pdf",
            &b,
        )
        .unwrap();
        let d = reopen(&o.files[0].1);
        assert!(meta_text(&d).contains("Title: Report") && meta_text(&d).contains("Author: Asha"));
        let o = each(&Op::Strip, "s.pdf", &o.files[0].1).unwrap();
        assert!(o.text.unwrap().contains("Title: Report"));
        assert!(meta_text(&reopen(&o.files[0].1)).contains("Title: —"));
    }

    #[test]
    fn bad_files_are_user_errors() {
        for b in [&b""[..], b"hello, not a pdf", b"%PDF-1.7\n garbage garbage"] {
            assert!(
                matches!(each(&Op::Count, "x.pdf", b), Err(Error::User(_))),
                "{:?}",
                String::from_utf8_lossy(b)
            );
            assert!(matches!(texts(b, ""), Err(Error::User(_))));
        }
    }
}
