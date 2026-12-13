//! Tables from files: CSV in any common encoding and separator (streamed, so a 500 MB file never sits in
//! memory), Excel and OpenDocument sheets, SQLite databases; written back as CSV, XLSX or JSON.
//! The CSV Studio pages through big files with a row index: the byte offset of every `STEP`th row.

use std::collections::HashMap;
use std::fs::File;
use std::io::{BufRead, BufReader, BufWriter, Cursor, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Deserialize;
use serde_json::{Map, Value, json};

use crate::Error;

/// Rows between index entries.
pub const STEP: u64 = 256;
/// The most rows an .xlsx sheet holds, header included.
const XLSX_ROWS: usize = 1_048_576;

/// A finished output: (file name, path, MIME type).
pub type Made = (String, PathBuf, &'static str);
pub struct Out {
    pub files: Vec<Made>,
    pub text: Option<String>,
}

fn user<T>(m: impl Into<String>) -> Result<T, Error> {
    Err(Error::User(m.into()))
}
fn stop(cancel: &AtomicBool) -> Result<(), Error> {
    if cancel.load(Ordering::Relaxed) {
        Err(Error::Cancelled)
    } else {
        Ok(())
    }
}
fn stem(name: &str) -> &str {
    let base = name.rsplit(['/', '\\']).next().unwrap_or(name);
    match base.rfind('.') {
        Some(i) if i > 0 => &base[..i],
        _ => base,
    }
}
fn ext(name: &str) -> String {
    name.rsplit('.').next().unwrap_or("").to_ascii_lowercase()
}

// ---------- reading text in any encoding ----------

/// The encoding of a text file from its first bytes: a BOM, valid UTF-8, or Windows-1252 (Latin-1).
pub fn sniff_encoding(head: &[u8]) -> (&'static encoding_rs::Encoding, usize) {
    if let Some((enc, bom)) = encoding_rs::Encoding::for_bom(head) {
        return (enc, bom);
    }
    // A cut multi-byte character at the end of the sample is still UTF-8.
    let valid = match std::str::from_utf8(head) {
        Ok(_) => true,
        Err(e) => e.error_len().is_none() && e.valid_up_to() + 4 > head.len(),
    };
    if valid {
        (encoding_rs::UTF_8, 0)
    } else {
        (encoding_rs::WINDOWS_1252, 0)
    }
}

/// Text from any reader as UTF-8 bytes, decoding on the fly.
pub struct Utf8Reader<R: Read> {
    inner: R,
    dec: Option<encoding_rs::Decoder>,
    raw: Vec<u8>,
    out: Vec<u8>,
    pos: usize,
    eof: bool,
}

impl<R: Read> Utf8Reader<R> {
    pub fn new(mut inner: R) -> Result<(Self, &'static str), Error> {
        let mut head = vec![0u8; 64 * 1024];
        let mut n = 0;
        while n < head.len() {
            let k = inner.read(&mut head[n..])?;
            if k == 0 {
                break;
            }
            n += k;
        }
        head.truncate(n);
        let (enc, bom) = sniff_encoding(&head);
        let dec = (enc != encoding_rs::UTF_8).then(|| enc.new_decoder_without_bom_handling());
        let mut r = Utf8Reader {
            inner,
            dec,
            raw: Vec::new(),
            out: Vec::new(),
            pos: 0,
            eof: false,
        };
        let body = head[bom..].to_vec();
        r.feed(&body, n < 64 * 1024);
        Ok((r, enc.name()))
    }
    fn feed(&mut self, bytes: &[u8], last: bool) {
        self.out.drain(..self.pos);
        self.pos = 0;
        match &mut self.dec {
            None => self.out.extend_from_slice(bytes),
            Some(d) => {
                let mut s = String::with_capacity(bytes.len() * 2 + 16);
                let need = d
                    .max_utf8_buffer_length(bytes.len())
                    .unwrap_or(bytes.len() * 3 + 16);
                s.reserve(need);
                let _ = d.decode_to_string(bytes, &mut s, last);
                self.out.extend_from_slice(s.as_bytes());
            }
        }
        if last {
            self.eof = true;
        }
    }
}

impl<R: Read> Read for Utf8Reader<R> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        while self.pos >= self.out.len() && !self.eof {
            self.raw.resize(256 * 1024, 0);
            let n = self.inner.read(&mut self.raw)?;
            let chunk = self.raw[..n].to_vec();
            self.feed(&chunk, n == 0);
        }
        let n = buf.len().min(self.out.len() - self.pos);
        buf[..n].copy_from_slice(&self.out[self.pos..self.pos + n]);
        self.pos += n;
        Ok(n)
    }
}

/// Tab, comma, semicolon or pipe: whichever splits the first line (outside quotes) most.
pub fn sniff_delim(sample: &[u8]) -> u8 {
    let line = sample.split(|&b| b == b'\n').next().unwrap_or(&[]);
    let mut quoted = false;
    let mut counts = [0usize; 4];
    for &b in line {
        if b == b'"' {
            quoted = !quoted;
        } else if !quoted && let Some(i) = b"\t,;|".iter().position(|&d| d == b) {
            counts[i] += 1;
        }
    }
    let best = (0..4).max_by_key(|&i| (counts[i], i == 1)).unwrap_or(1);
    if counts[best] == 0 {
        b','
    } else {
        b"\t,;|"[best]
    }
}

/// A CSV reader over decoded text with the separator found, tolerant of ragged rows.
fn csv_reader<R: Read>(r: R, delim: u8) -> csv::Reader<R> {
    csv::ReaderBuilder::new()
        .delimiter(delim)
        .has_headers(false)
        .flexible(true)
        .from_reader(r)
}

/// Opens a CSV/TSV for reading: decoded to UTF-8, separator sniffed. Returns (reader, separator, encoding).
pub type CsvIn<R> = csv::Reader<BufReader<Utf8Reader<R>>>;

pub fn open_csv<R: Read>(r: R) -> Result<(CsvIn<R>, u8, &'static str), Error> {
    let (u, enc) = Utf8Reader::new(r)?;
    let mut b = BufReader::with_capacity(256 * 1024, u);
    let delim = sniff_delim(b.fill_buf()?);
    Ok((csv_reader(b, delim), delim, enc))
}

fn rec(r: &csv::StringRecord) -> Vec<String> {
    r.iter().map(str::to_string).collect()
}
fn csv_err(e: csv::Error) -> Error {
    match e.kind() {
        csv::ErrorKind::Io(_) => Error::Engine(e.to_string()),
        csv::ErrorKind::Utf8 { pos, .. } => Error::User(format!(
            "Row {} isn't readable text.",
            pos.as_ref().map_or(0, |p| p.record() + 1)
        )),
        _ => Error::User(format!("This CSV can't be read: {e}")),
    }
}

fn writer(path: &Path) -> Result<csv::Writer<BufWriter<File>>, Error> {
    Ok(csv::WriterBuilder::new()
        .flexible(true)
        .from_writer(BufWriter::with_capacity(256 * 1024, File::create(path)?)))
}

// ---------- the CSV Studio: index, page, query ----------

/// A table opened for paging: a UTF-8, comma-separated file plus the byte offset of every STEP-th row.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Opened {
    pub head: Vec<String>,
    pub rows: u64,
    pub encoding: String,
    pub delim: String,
    /// The UTF-8 copy to page from, when the file wasn't already UTF-8 comma-separated (else None: page the original).
    pub copy: Option<String>,
    pub index: String,
}

fn write_index(path: &Path, offsets: &[u64]) -> Result<(), Error> {
    let mut w = BufWriter::new(File::create(path)?);
    for o in offsets {
        w.write_all(&o.to_le_bytes())?;
    }
    w.flush()?;
    Ok(())
}
fn read_index(path: &Path) -> Result<Vec<u64>, Error> {
    let b = std::fs::read(path)?;
    Ok(b.as_chunks::<8>()
        .0
        .iter()
        .map(|c| u64::from_le_bytes(*c))
        .collect())
}

/// Reads the whole file once: counts rows and records where every STEP-th row starts. A file that isn't
/// UTF-8 and comma-separated is copied as such into `dir` first, so pages can seek in it.
pub fn index<R: Read>(
    r: R,
    dir: &Path,
    cancel: &AtomicBool,
    mut tick: impl FnMut(u64),
) -> Result<Opened, Error> {
    let (mut rd, delim, enc) = open_csv(r)?;
    let idx = dir.join("table.idx");
    let mut offsets = Vec::new();
    let mut head = Vec::new();
    let mut rows = 0u64;
    let mut record = csv::ByteRecord::new();
    let plain = enc == "UTF-8" && delim == b',';
    let copy = (!plain).then(|| dir.join("table.csv"));
    let mut w = match &copy {
        Some(p) => Some(writer(p)?),
        None => None,
    };
    loop {
        let pos = rd.position().byte();
        if !rd.read_byte_record(&mut record).map_err(csv_err)? {
            break;
        }
        if record.len() == 1 && record[0].is_empty() {
            continue; // blank line
        }
        if let Some(w) = w.as_mut() {
            // Offsets are in the copy: where the writer is before this row.
            w.flush()?;
            let at = w.get_ref().get_ref().stream_position()?;
            if head.is_empty() {
                head = record
                    .iter()
                    .map(|f| String::from_utf8_lossy(f).into_owned())
                    .collect();
            } else {
                if rows.is_multiple_of(STEP) {
                    offsets.push(at);
                }
                rows += 1;
            }
            w.write_byte_record(&record).map_err(csv_err)?;
        } else if head.is_empty() {
            head = record
                .iter()
                .map(|f| String::from_utf8_lossy(f).into_owned())
                .collect();
        } else {
            if rows.is_multiple_of(STEP) {
                offsets.push(pos);
            }
            rows += 1;
        }
        if rows.is_multiple_of(65_536) {
            stop(cancel)?;
            tick(rows);
        }
    }
    if let Some(mut w) = w {
        w.flush()?;
    }
    if head.is_empty() {
        return user("This file is empty.");
    }
    // The UTF-8 BOM is skipped by the reader; the first row's offset is past it.
    write_index(&idx, &offsets)?;
    Ok(Opened {
        head,
        rows,
        encoding: enc.to_string(),
        delim: (delim as char).to_string(),
        copy: copy.map(|p| p.to_string_lossy().into_owned()),
        index: idx.to_string_lossy().into_owned(),
    })
}

/// Rows `start..start+count` as arrays of strings. With an index (and a seekable UTF-8 comma file) it seeks;
/// without one it reads from the top, which is instant for the first pages.
pub fn page<R: Read + Seek>(
    mut r: R,
    index: Option<&Path>,
    start: u64,
    count: usize,
) -> Result<Value, Error> {
    let count = count.min(5000);
    let mut rows = Vec::with_capacity(count);
    let mut head = Value::Null;
    match index {
        Some(ix) => {
            let offs = read_index(ix)?;
            let slot = (start / STEP) as usize;
            let Some(&at) = offs.get(slot) else {
                return Ok(json!({ "rows": [] }));
            };
            // A descriptor that can't seek (a pipe from a cloud app) is read up to the page instead.
            if r.seek(SeekFrom::Start(at)).is_err() {
                std::io::copy(&mut r.by_ref().take(at), &mut std::io::sink())?;
            }
            let mut rd = csv_reader(BufReader::with_capacity(64 * 1024, r), b',');
            let mut skip = start % STEP;
            let mut rec_ = csv::StringRecord::new();
            while rows.len() < count && rd.read_record(&mut rec_).map_err(csv_err)? {
                if rec_.len() == 1 && rec_[0].is_empty() {
                    continue;
                }
                if skip > 0 {
                    skip -= 1;
                    continue;
                }
                rows.push(rec(&rec_));
            }
        }
        None => {
            let (mut rd, delim, enc) = open_csv(r)?;
            let mut rec_ = csv::StringRecord::new();
            let mut n = 0u64;
            while rows.len() < count && rd.read_record(&mut rec_).map_err(csv_err)? {
                if rec_.len() == 1 && rec_[0].is_empty() {
                    continue;
                }
                if head.is_null() {
                    head = json!({ "head": rec(&rec_), "delim": (delim as char).to_string(), "encoding": enc });
                    continue;
                }
                if n >= start {
                    rows.push(rec(&rec_));
                }
                n += 1;
            }
        }
    }
    Ok(json!({ "rows": rows, "meta": head }))
}

/// One test on a column, as in Sort & Filter Data: "=", "!=", "<", "<=", ">", ">=", "contains", "!contains",
/// "starts", "ends", "empty", "!empty". Text compares without case; numbers as numbers.
#[derive(Debug, Deserialize, Clone)]
pub struct Filter {
    pub col: usize,
    pub op: String,
    #[serde(default)]
    pub value: String,
}

pub fn num(s: &str) -> Option<f64> {
    let t = s
        .trim()
        .trim_start_matches(['$', '€', '£', '₹', '¥'])
        .trim()
        .replace('−', "-");
    // 1,234,567.89: commas only between groups of three.
    let t = if t.contains(',') {
        let (int, frac) = t.split_once('.').map_or((t.as_str(), ""), |(a, b)| (a, b));
        let groups: Vec<&str> = int.trim_start_matches(['-', '+']).split(',').collect();
        let ok = (1..=3).contains(&groups[0].len())
            && groups[1..].iter().all(|g| g.len() == 3)
            && groups.iter().all(|g| g.bytes().all(|b| b.is_ascii_digit()))
            && frac.bytes().all(|b| b.is_ascii_digit());
        if !ok {
            return None;
        }
        t.replace(',', "")
    } else {
        t
    };
    let b = t.as_bytes();
    if !b.iter().any(u8::is_ascii_digit)
        || !b.iter().all(|c| c.is_ascii_digit() || b"+-.eE".contains(c))
    {
        return None;
    }
    t.parse::<f64>().ok().filter(|x| x.is_finite())
}

fn natural(a: &str, b: &str) -> std::cmp::Ordering {
    let (ma, mb) = (a.trim().is_empty(), b.trim().is_empty());
    if ma || mb {
        return ma.cmp(&mb);
    }
    match (num(a), num(b)) {
        (Some(x), Some(y)) => x.partial_cmp(&y).unwrap_or(std::cmp::Ordering::Equal),
        _ => a.to_lowercase().cmp(&b.to_lowercase()),
    }
}

pub fn passes(cell: &str, f: &Filter) -> bool {
    let a = cell.trim();
    let low = a.to_lowercase();
    let w = f.value.trim().to_lowercase();
    match f.op.as_str() {
        "contains" => low.contains(&w),
        "!contains" => !low.contains(&w),
        "starts" => low.starts_with(&w),
        "ends" => low.ends_with(&w),
        "empty" => a.is_empty(),
        "!empty" => !a.is_empty(),
        "=" | "!=" => {
            let same = match (num(a), num(&f.value)) {
                (Some(x), Some(y)) => x == y,
                _ => low == w,
            };
            same == (f.op == "=")
        }
        op => {
            if a.is_empty() {
                return false;
            }
            let o = natural(a, &f.value);
            match op {
                "<" => o.is_lt(),
                "<=" => o.is_le(),
                ">" => o.is_gt(),
                ">=" => o.is_ge(),
                _ => false,
            }
        }
    }
}

/// Keeps rows that pass every filter, optionally sorts by one column and keeps some columns, into a new
/// UTF-8 CSV in `dir`, indexed for paging. Sorting holds the kept rows in memory, so it stops at 2 million.
#[allow(clippy::too_many_arguments)]
pub fn query<R: Read>(
    r: R,
    dir: &Path,
    filters: &[Filter],
    sort: Option<(usize, bool)>,
    columns: Option<&[usize]>,
    search: &str,
    cancel: &AtomicBool,
    mut tick: impl FnMut(u64),
) -> Result<Opened, Error> {
    let (mut rd, _, enc) = open_csv(r)?;
    let out = dir.join("result.csv");
    let mut w = writer(&out)?;
    let mut head: Option<Vec<String>> = None;
    let mut rec_ = csv::StringRecord::new();
    let mut kept: Vec<Vec<String>> = Vec::new();
    let mut offsets = Vec::new();
    let mut rows = 0u64;
    let mut seen = 0u64;
    let needle = search.trim().to_lowercase();
    let pick = |r: &csv::StringRecord| -> Vec<String> {
        match columns {
            Some(c) => c
                .iter()
                .map(|&i| r.get(i).unwrap_or("").to_string())
                .collect(),
            None => rec(r),
        }
    };
    while rd.read_record(&mut rec_).map_err(csv_err)? {
        if rec_.len() == 1 && rec_[0].is_empty() {
            continue;
        }
        if head.is_none() {
            let h = pick(&rec_);
            if let Some(f) = filters.iter().find(|f| f.col >= rec_.len()) {
                return Err(Error::Engine(format!("no column {}", f.col)));
            }
            w.write_record(&h).map_err(csv_err)?;
            head = Some(h);
            continue;
        }
        seen += 1;
        if seen.is_multiple_of(65_536) {
            stop(cancel)?;
            tick(seen);
        }
        if !filters
            .iter()
            .all(|f| passes(rec_.get(f.col).unwrap_or(""), f))
        {
            continue;
        }
        if !needle.is_empty() && !rec_.iter().any(|c| c.to_lowercase().contains(&needle)) {
            continue;
        }
        if sort.is_some() {
            if kept.len() >= 2_000_000 {
                return user("Sorting works on up to 2 million rows. Filter the table first.");
            }
            kept.push(rec(&rec_));
        } else {
            w.flush()?;
            if rows.is_multiple_of(STEP) {
                offsets.push(w.get_ref().get_ref().stream_position()?);
            }
            w.write_record(pick(&rec_)).map_err(csv_err)?;
            rows += 1;
        }
    }
    let Some(head) = head else {
        return user("This file is empty.");
    };
    if let Some((c, desc)) = sort {
        kept.sort_by(|a, b| {
            let o = natural(
                a.get(c).map_or("", String::as_str),
                b.get(c).map_or("", String::as_str),
            );
            if desc { o.reverse() } else { o }
        });
        for r in &kept {
            w.flush()?;
            if rows.is_multiple_of(STEP) {
                offsets.push(w.get_ref().get_ref().stream_position()?);
            }
            let row: Vec<&str> = match columns {
                Some(cs) => cs
                    .iter()
                    .map(|&i| r.get(i).map_or("", String::as_str))
                    .collect(),
                None => r.iter().map(String::as_str).collect(),
            };
            w.write_record(row).map_err(csv_err)?;
            rows += 1;
        }
    }
    w.flush()?;
    let idx = dir.join("result.idx");
    write_index(&idx, &offsets)?;
    Ok(Opened {
        head,
        rows,
        encoding: enc.to_string(),
        delim: ",".into(),
        copy: Some(out.to_string_lossy().into_owned()),
        index: idx.to_string_lossy().into_owned(),
    })
}

// ---------- spreadsheets ----------

fn cell_text(c: &calamine::Data) -> String {
    use calamine::Data;
    match c {
        Data::Empty => String::new(),
        Data::String(s) => s.clone(),
        Data::Float(f) => {
            if f.fract() == 0.0 && f.abs() < 1e15 {
                format!("{}", *f as i64)
            } else {
                format!("{f}")
            }
        }
        Data::Int(i) => i.to_string(),
        Data::Bool(b) => if *b { "TRUE" } else { "FALSE" }.to_string(),
        Data::DateTime(d) => excel_date(d.as_f64()),
        Data::DateTimeIso(s) | Data::DurationIso(s) => s.clone(),
        Data::Error(e) => format!("#{e:?}").to_uppercase(),
    }
}

/// An Excel serial date (days since 1899-12-30) as 2026-12-13 or 2026-12-13 09:30.
fn excel_date(v: f64) -> String {
    let days = v.floor() as i64;
    let secs = ((v - v.floor()) * 86_400.0).round() as i64;
    // Days from 1970-01-01, then the civil date (Howard Hinnant's algorithm).
    let z = days - 25_569 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    if secs == 0 {
        format!("{y:04}-{m:02}-{d:02}")
    } else if v < 1.0 {
        format!("{:02}:{:02}", secs / 3600, secs / 60 % 60)
    } else {
        format!(
            "{y:04}-{m:02}-{d:02} {:02}:{:02}",
            secs / 3600,
            secs / 60 % 60
        )
    }
}

/// Named sheets of rows.
pub type Sheets = Vec<(String, Vec<Vec<String>>)>;

/// Every sheet of a workbook (.xlsx, .xlsm, .xls, .xlsb, .ods) as rows of text.
pub fn sheets(bytes: Vec<u8>) -> Result<Sheets, Error> {
    use calamine::Reader;
    let mut wb = calamine::open_workbook_auto_from_rs(Cursor::new(bytes)).map_err(|e| {
        Error::User(format!(
            "This isn't a spreadsheet Excel or OpenOffice can open ({e})."
        ))
    })?;
    let names = wb.sheet_names().to_vec();
    let mut out = Vec::new();
    for n in names {
        let range = match wb.worksheet_range(&n) {
            Ok(r) => r,
            Err(_) => continue, // chart sheets and the like
        };
        // Merged cells: the value sits in the top-left cell only, as Excel stores it.
        let rows: Vec<Vec<String>> = range
            .rows()
            .map(|r| r.iter().map(cell_text).collect())
            .collect();
        let (r0, _) = range.start().unwrap_or((0, 0));
        let mut full = vec![vec![]; r0 as usize];
        full.extend(rows);
        // Leading empty rows above the data aren't kept.
        while full.first().is_some_and(|r| r.iter().all(String::is_empty)) {
            full.remove(0);
        }
        out.push((n, full));
    }
    if out.is_empty() {
        return user("This workbook has no sheets with cells.");
    }
    Ok(out)
}

fn save_csv(path: &Path, rows: &[Vec<String>]) -> Result<(), Error> {
    let mut w = writer(path)?;
    for r in rows {
        w.write_record(r).map_err(csv_err)?;
    }
    w.flush()?;
    Ok(())
}

/// Number-looking text becomes a number cell; zip codes and phone numbers with leading zeros stay text.
fn put(ws: &mut rust_xlsxwriter::Worksheet, r: u32, c: u16, v: &str) -> Result<(), Error> {
    let t = v.trim();
    let numeric = !t.is_empty()
        && !(t.len() > 1 && t.starts_with('0') && !t.starts_with("0."))
        && t.len() < 16
        && t.bytes()
            .all(|b| b.is_ascii_digit() || b"-.eE+".contains(&b));
    let res = match (numeric, t.parse::<f64>()) {
        (true, Ok(x)) if x.is_finite() => ws.write_number(r, c, x).map(|_| ()),
        _ if t.eq_ignore_ascii_case("true") || t.eq_ignore_ascii_case("false") => ws
            .write_boolean(r, c, t.eq_ignore_ascii_case("true"))
            .map(|_| ()),
        _ if v.is_empty() => Ok(()),
        _ => ws.write_string(r, c, v).map(|_| ()),
    };
    res.map_err(|e| Error::Engine(e.to_string()))
}

/// Sheets of rows → one .xlsx: the first row bold, frozen and filterable, columns sized to their text.
pub fn write_xlsx(
    path: &Path,
    sheets: &[(String, Vec<Vec<String>>)],
    cancel: &AtomicBool,
) -> Result<(), Error> {
    let mut wb = rust_xlsxwriter::Workbook::new();
    let bold = rust_xlsxwriter::Format::new().set_bold();
    let mut used = std::collections::HashSet::new();
    for (name, rows) in sheets {
        if rows.len() > XLSX_ROWS {
            return user(format!(
                "{name} has {} rows; an Excel sheet holds at most 1,048,576.",
                rows.len()
            ));
        }
        // Sheet names: 31 characters, none of []:*?/\ and unique.
        let mut base: String = name
            .chars()
            .filter(|c| !"[]:*?/\\".contains(*c))
            .take(31)
            .collect();
        if base.trim().is_empty() {
            base = "Sheet".into();
        }
        let mut n = base.clone();
        let mut k = 2;
        while !used.insert(n.to_lowercase()) {
            let s = format!(" ({k})");
            n = format!("{}{s}", base.chars().take(31 - s.len()).collect::<String>());
            k += 1;
        }
        let ws = wb.add_worksheet();
        ws.set_name(&n).map_err(|e| Error::Engine(e.to_string()))?;
        let mut widths: Vec<usize> = Vec::new();
        for (i, row) in rows.iter().enumerate() {
            if i.is_multiple_of(50_000) {
                stop(cancel)?;
            }
            if row.len() > 16_384 {
                return user("An Excel sheet holds at most 16,384 columns.");
            }
            for (j, v) in row.iter().enumerate() {
                if i == 0 {
                    ws.write_string_with_format(0, j as u16, v, &bold)
                        .map_err(|e| Error::Engine(e.to_string()))?;
                } else {
                    put(ws, i as u32, j as u16, v)?;
                }
                if i < 1000 {
                    if widths.len() <= j {
                        widths.resize(j + 1, 0);
                    }
                    widths[j] = widths[j].max(v.chars().count());
                }
            }
        }
        for (j, w) in widths.iter().enumerate() {
            ws.set_column_width(j as u16, (*w as f64 + 2.0).clamp(6.0, 60.0))
                .map_err(|e| Error::Engine(e.to_string()))?;
        }
        if rows.len() > 1 {
            ws.set_freeze_panes(1, 0)
                .map_err(|e| Error::Engine(e.to_string()))?;
            let cols = rows[0].len().max(1) as u16;
            ws.autofilter(0, 0, (rows.len() - 1) as u32, cols - 1)
                .map_err(|e| Error::Engine(e.to_string()))?;
        }
    }
    wb.save(path).map_err(|e| Error::Engine(e.to_string()))
}

/// Reads a whole CSV into rows (for .xlsx output, which needs them anyway).
pub fn csv_rows<R: Read>(r: R, cancel: &AtomicBool) -> Result<Vec<Vec<String>>, Error> {
    let (mut rd, _, _) = open_csv(r)?;
    let mut rows = Vec::new();
    let mut rec_ = csv::StringRecord::new();
    while rd.read_record(&mut rec_).map_err(csv_err)? {
        if rec_.len() == 1 && rec_[0].is_empty() {
            continue;
        }
        if rows.len().is_multiple_of(65_536) {
            stop(cancel)?;
        }
        if rows.len() > XLSX_ROWS {
            return user("This CSV has more rows than an Excel sheet holds (1,048,576).");
        }
        rows.push(rec(&rec_));
    }
    Ok(rows)
}

fn rows_to_json(rows: &[Vec<String>]) -> Value {
    let Some((head, body)) = rows.split_first() else {
        return json!([]);
    };
    let names: Vec<String> = head
        .iter()
        .enumerate()
        .map(|(i, h)| {
            if h.trim().is_empty() {
                format!("Column {}", i + 1)
            } else {
                h.clone()
            }
        })
        .collect();
    Value::Array(
        body.iter()
            .filter(|r| r.iter().any(|c| !c.is_empty()))
            .map(|r| {
                let mut m = Map::new();
                for (i, n) in names.iter().enumerate() {
                    let v = r.get(i).map_or("", String::as_str);
                    let val = if v.is_empty() {
                        Value::Null
                    } else if let (Some(x), false) = (
                        num(v),
                        v.trim().len() > 1
                            && v.trim().starts_with('0')
                            && !v.trim().starts_with("0."),
                    ) {
                        serde_json::Number::from_f64(x).map_or(Value::String(v.into()), |n| {
                            if x.fract() == 0.0 && x.abs() < 9e15 {
                                Value::from(x as i64)
                            } else {
                                Value::Number(n)
                            }
                        })
                    } else if v == "TRUE" || v == "FALSE" {
                        Value::Bool(v == "TRUE")
                    } else {
                        Value::String(v.into())
                    };
                    m.insert(n.clone(), val);
                }
                Value::Object(m)
            })
            .collect(),
    )
}

fn json_to_rows(v: &Value) -> Result<Vec<Vec<String>>, Error> {
    let items: &Vec<Value> = match v {
        Value::Array(a) => a,
        Value::Object(o) => match o.values().find(|x| x.is_array()) {
            Some(Value::Array(a)) => a,
            _ => return user("Give a JSON list of objects, like [{\"name\": \"Ana\"}]."),
        },
        _ => return user("Give a JSON list of objects, like [{\"name\": \"Ana\"}]."),
    };
    let mut head: Vec<String> = Vec::new();
    let mut flat: Vec<HashMap<String, String>> = Vec::new();
    fn walk(v: &Value, path: String, out: &mut HashMap<String, String>, head: &mut Vec<String>) {
        match v {
            Value::Object(o) if !o.is_empty() => {
                for (k, x) in o {
                    walk(
                        x,
                        if path.is_empty() {
                            k.clone()
                        } else {
                            format!("{path}.{k}")
                        },
                        out,
                        head,
                    );
                }
            }
            _ => {
                let s = match v {
                    Value::Null => String::new(),
                    Value::String(s) => s.clone(),
                    Value::Array(a) if a.iter().all(|x| !x.is_object() && !x.is_array()) => a
                        .iter()
                        .map(|x| match x {
                            Value::String(s) => s.clone(),
                            Value::Null => String::new(),
                            o => o.to_string(),
                        })
                        .collect::<Vec<_>>()
                        .join("; "),
                    o => o.to_string(),
                };
                let key = if path.is_empty() {
                    "value".to_string()
                } else {
                    path
                };
                if !head.contains(&key) {
                    head.push(key.clone());
                }
                out.insert(key, s);
            }
        }
    }
    for it in items {
        let mut m = HashMap::new();
        walk(it, String::new(), &mut m, &mut head);
        flat.push(m);
    }
    let mut rows = vec![head.clone()];
    rows.extend(flat.iter().map(|m| {
        head.iter()
            .map(|h| m.get(h).cloned().unwrap_or_default())
            .collect()
    }));
    Ok(rows)
}

// ---------- SQL ----------

fn ident(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}

/// A table name from a file name: letters, digits and _; starts with a letter.
pub fn table_name(file: &str, taken: &mut Vec<String>) -> String {
    let mut t: String = stem(file)
        .chars()
        .map(|c| {
            if c.is_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '_'
            }
        })
        .collect();
    t = t.trim_matches('_').to_string();
    if t.is_empty() || t.starts_with(|c: char| c.is_ascii_digit()) {
        t = format!("t_{t}");
    }
    let base = t.clone();
    let mut k = 2;
    while taken.contains(&t) {
        t = format!("{base}_{k}");
        k += 1;
    }
    taken.push(t.clone());
    t
}

fn sql_value(v: &str) -> rusqlite::types::Value {
    use rusqlite::types::Value as V;
    let t = v.trim();
    if t.is_empty() {
        return V::Null;
    }
    let lead_zero = t.len() > 1 && t.starts_with('0') && !t.starts_with("0.");
    if !lead_zero
        && t.bytes().all(|b| b.is_ascii_digit() || b == b'-')
        && let Ok(i) = t.parse::<i64>()
    {
        return V::Integer(i);
    }
    if !lead_zero
        && t.bytes()
            .all(|b| b.is_ascii_digit() || b"-.eE+".contains(&b))
        && let Ok(f) = t.parse::<f64>()
        && f.is_finite()
    {
        return V::Real(f);
    }
    V::Text(v.to_string())
}

/// Loads CSVs into a scratch database in `dir` (one table each, named after the file) and runs one
/// read-only query. Writes the result as CSV; returns it with the table list.
pub fn sql_over_csv(
    files: Vec<(String, File)>,
    query: &str,
    dir: &Path,
    cancel: &AtomicBool,
) -> Result<Out, Error> {
    if query.trim().is_empty() {
        return user("Write a query, like SELECT * FROM sales LIMIT 10.");
    }
    let db_path = dir.join("scratch.db");
    let db = rusqlite::Connection::open(&db_path).map_err(|e| Error::Engine(e.to_string()))?;
    db.execute_batch("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;")
        .map_err(|e| Error::Engine(e.to_string()))?;
    let mut taken = Vec::new();
    let mut tables = Vec::new();
    for (name, f) in files {
        let t = table_name(&name, &mut taken);
        let (mut rd, _, _) = open_csv(f)?;
        let mut rec_ = csv::StringRecord::new();
        let mut head: Vec<String> = Vec::new();
        while head.is_empty() && rd.read_record(&mut rec_).map_err(csv_err)? {
            if !(rec_.len() == 1 && rec_[0].is_empty()) {
                let mut seen = Vec::new();
                head = rec_
                    .iter()
                    .enumerate()
                    .map(|(i, h)| {
                        let mut c = if h.trim().is_empty() {
                            format!("column_{}", i + 1)
                        } else {
                            h.trim().to_string()
                        };
                        let base = c.clone();
                        let mut k = 2;
                        while seen.contains(&c.to_lowercase()) {
                            c = format!("{base}_{k}");
                            k += 1;
                        }
                        seen.push(c.to_lowercase());
                        c
                    })
                    .collect();
            }
        }
        if head.is_empty() {
            return user(format!("{name} is empty."));
        }
        let cols = head.iter().map(|h| ident(h)).collect::<Vec<_>>().join(", ");
        db.execute(&format!("CREATE TABLE {} ({cols})", ident(&t)), [])
            .map_err(|e| Error::Engine(e.to_string()))?;
        let tx = db
            .unchecked_transaction()
            .map_err(|e| Error::Engine(e.to_string()))?;
        let mut n = 0u64;
        {
            let marks = vec!["?"; head.len()].join(", ");
            let mut ins = tx
                .prepare(&format!("INSERT INTO {} VALUES ({marks})", ident(&t)))
                .map_err(|e| Error::Engine(e.to_string()))?;
            while rd.read_record(&mut rec_).map_err(csv_err)? {
                if rec_.len() == 1 && rec_[0].is_empty() {
                    continue;
                }
                let vals: Vec<rusqlite::types::Value> = (0..head.len())
                    .map(|i| sql_value(rec_.get(i).unwrap_or("")))
                    .collect();
                ins.execute(rusqlite::params_from_iter(vals))
                    .map_err(|e| Error::Engine(e.to_string()))?;
                n += 1;
                if n.is_multiple_of(50_000) {
                    stop(cancel)?;
                }
            }
        }
        tx.commit().map_err(|e| Error::Engine(e.to_string()))?;
        tables.push(format!("{t} ({n} rows): {}", head.join(", ")));
    }
    let out = run_query(&db, query, dir, cancel)?;
    drop(db);
    let _ = std::fs::remove_file(&db_path);
    Ok(Out {
        files: out.files,
        text: Some(format!(
            "Tables: {}\n\n{}",
            tables.join("; "),
            out.text.unwrap_or_default()
        )),
    })
}

/// Runs one statement that only reads, writing every row to result.csv; the text shows the first 50.
fn run_query(
    db: &rusqlite::Connection,
    query: &str,
    dir: &Path,
    cancel: &AtomicBool,
) -> Result<Out, Error> {
    let mut st = db
        .prepare(query.trim().trim_end_matches(';'))
        .map_err(|e| Error::User(format!("The query has a problem: {e}")))?;
    if !st.readonly() {
        return user(
            "Only queries that read (SELECT, WITH, PRAGMA) run here; the data isn't changed.",
        );
    }
    let names: Vec<String> = st.column_names().map(|s| s.to_string()).collect();
    if names.is_empty() {
        return user("This query returns no columns.");
    }
    let path = dir.join("result.csv");
    let mut w = writer(&path)?;
    w.write_record(&names).map_err(csv_err)?;
    let mut rows = st
        .query([])
        .map_err(|e| Error::User(format!("The query has a problem: {e}")))?;
    let mut shown = vec![names.clone()];
    let mut n = 0u64;
    while let Some(r) = rows
        .next()
        .map_err(|e| Error::User(format!("The query has a problem: {e}")))?
    {
        let vals: Vec<String> = (0..names.len())
            .map(|i| match r.get_ref(i) {
                Ok(rusqlite::types::ValueRef::Null) | Err(_) => String::new(),
                Ok(rusqlite::types::ValueRef::Integer(x)) => x.to_string(),
                Ok(rusqlite::types::ValueRef::Real(x)) => format!("{x}"),
                Ok(rusqlite::types::ValueRef::Text(t)) => String::from_utf8_lossy(t).into_owned(),
                Ok(rusqlite::types::ValueRef::Blob(b)) => format!("[{} bytes]", b.len()),
            })
            .collect();
        if shown.len() <= 50 {
            shown.push(vals.clone());
        }
        w.write_record(&vals).map_err(csv_err)?;
        n += 1;
        if n.is_multiple_of(50_000) {
            stop(cancel)?;
        }
    }
    w.flush()?;
    let mut text = format!("{n} {}\n", if n == 1 { "row" } else { "rows" });
    let mut cw = csv::WriterBuilder::new().flexible(true).from_writer(vec![]);
    for r in &shown {
        cw.write_record(r).map_err(csv_err)?;
    }
    text.push_str(&String::from_utf8_lossy(
        &cw.into_inner().map_err(|e| Error::Engine(e.to_string()))?,
    ));
    Ok(Out {
        files: vec![("result.csv".into(), path, "text/csv")],
        text: Some(text),
    })
}

/// A SQLite file: its tables with row counts and columns, or a read-only query's rows.
pub fn sqlite(
    mut f: File,
    query: Option<&str>,
    dir: &Path,
    cancel: &AtomicBool,
) -> Result<Out, Error> {
    let copy = dir.join("db.sqlite");
    {
        let mut head = [0u8; 16];
        let n = f.read(&mut head)?;
        if n < 16 || &head != b"SQLite format 3\0" {
            return user("This isn't a SQLite database (.db, .sqlite).");
        }
        let mut w = BufWriter::new(File::create(&copy)?);
        w.write_all(&head)?;
        std::io::copy(&mut f, &mut w)?;
        w.flush()?;
    }
    let db =
        rusqlite::Connection::open_with_flags(&copy, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|e| Error::User(format!("This database can't be opened: {e}")))?;
    db.execute_batch("PRAGMA query_only=1;")
        .map_err(|e| Error::Engine(e.to_string()))?;
    let out = match query.map(str::trim).filter(|q| !q.is_empty()) {
        Some(q) => run_query(&db, q, dir, cancel)?,
        None => {
            let mut st = db
                .prepare("SELECT name, type, sql FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name")
                .map_err(|e| Error::User(format!("This database can't be read: {e}")))?;
            let items: Vec<(String, String, String)> = st
                .query_map([], |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                    ))
                })
                .map_err(|e| Error::Engine(e.to_string()))?
                .filter_map(Result::ok)
                .collect();
            let mut text = String::new();
            let mut list = Vec::new();
            for (name, kind, _) in &items {
                let n: i64 = db
                    .query_row(&format!("SELECT count(*) FROM {}", ident(name)), [], |r| {
                        r.get(0)
                    })
                    .unwrap_or(-1);
                let cols: Vec<String> = db
                    .prepare(&format!("PRAGMA table_info({})", ident(name)))
                    .and_then(|mut s| {
                        s.query_map([], |r| {
                            Ok(
                                format!("{} {}", r.get::<_, String>(1)?, r.get::<_, String>(2)?)
                                    .trim()
                                    .to_string(),
                            )
                        })?
                        .collect()
                    })
                    .unwrap_or_default();
                text.push_str(&format!("{kind} {name}: {n} rows\n  {}\n", cols.join(", ")));
                list.push(json!({ "name": name, "kind": kind, "rows": n, "columns": cols }));
            }
            if items.is_empty() {
                text = "This database has no tables.".into();
            }
            Out {
                files: vec![],
                text: Some(json!({ "summary": text, "tables": list }).to_string()),
            }
        }
    };
    drop(db);
    let _ = std::fs::remove_file(&copy);
    Ok(out)
}

// ---------- Parquet ----------

/// One Parquet value as CSV text: strings bare, nulls empty, binary as a size, nested values as JSON-like text.
fn parquet_cell(v: &parquet::record::Field) -> String {
    use parquet::record::Field as F;
    match v {
        F::Null => String::new(),
        F::Str(s) => s.clone(),
        F::Bytes(b) => match std::str::from_utf8(b.data()) {
            Ok(s) => s.to_string(),
            Err(_) => format!("[{} bytes]", b.len()),
        },
        F::Float(x) => format!("{x}"),
        F::Double(x) => format!("{x}"),
        other => other.to_string().trim_matches('"').to_string(),
    }
}

/// Streams every row of a Parquet file into a CSV; returns the columns and their types and the row count.
pub fn parquet_to_csv(
    f: File,
    out: &Path,
    cancel: &AtomicBool,
    mut tick: impl FnMut(u64),
) -> Result<Value, Error> {
    use parquet::file::reader::{FileReader, SerializedFileReader};
    let bad = |e: parquet::errors::ParquetError| {
        Error::User(format!("This Parquet file can't be read ({e})."))
    };
    let r = SerializedFileReader::new(f).map_err(bad)?;
    let meta = r.metadata().file_metadata();
    let schema = meta.schema_descr();
    let top = schema.root_schema().get_fields();
    let head: Vec<String> = top.iter().map(|t| t.name().to_string()).collect();
    let types: Vec<String> = top
        .iter()
        .map(|t| {
            if t.is_group() {
                return "nested".to_string();
            }
            let b = t.get_basic_info();
            // The logical type, else the older converted type, else the stored one, in plain words.
            let raw = match b.logical_type_ref() {
                Some(l) => format!("{l:?}"),
                None if b.converted_type() != parquet::basic::ConvertedType::NONE => {
                    format!("{:?}", b.converted_type())
                }
                None => format!("{:?}", t.get_physical_type()),
            }
            .to_ascii_uppercase();
            let word = |k: &str| raw.starts_with(k);
            if word("STRING") || word("UTF8") || word("ENUM") || word("JSON") {
                "text"
            } else if word("DATE") {
                "date"
            } else if word("TIMESTAMP") {
                "date-time"
            } else if word("TIME") {
                "time"
            } else if word("DECIMAL") {
                "decimal"
            } else if word("INT") || word("UINT") {
                "integer"
            } else if word("FLOAT") || word("DOUBLE") {
                "number"
            } else if word("BOOLEAN") {
                "yes/no"
            } else {
                "bytes"
            }
            .to_string()
        })
        .collect();
    let total = meta.num_rows();
    let mut w = writer(out)?;
    w.write_record(&head).map_err(csv_err)?;
    let mut n = 0u64;
    for row in r.get_row_iter(None).map_err(bad)? {
        let row = row.map_err(bad)?;
        let cells: Vec<String> = row
            .get_column_iter()
            .map(|(_, v)| parquet_cell(v))
            .collect();
        w.write_record(&cells).map_err(csv_err)?;
        n += 1;
        if n.is_multiple_of(65_536) {
            stop(cancel)?;
            tick(n);
        }
    }
    w.flush()?;
    Ok(
        json!({ "rows": total, "columns": head.iter().zip(&types).map(|(h, t)| json!({ "name": h, "type": t })).collect::<Vec<_>>(), "created": meta.created_by() }),
    )
}

// ---------- the job ----------

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Op {
    /// Excel/ODS → one CSV per sheet (or the named one).
    ExcelToCsv {
        sheet: Option<String>,
        delim: Option<String>,
    },
    /// Excel/ODS → JSON, an array of row objects (an object of sheets when there are several).
    ExcelToJson {
        sheet: Option<String>,
    },
    /// CSV/TSV and JSON files → one .xlsx with a sheet each.
    ToExcel {
        name: Option<String>,
    },
    /// Sheets of a workbook with their sizes and first rows.
    ExcelInfo,
    /// CSVs stacked into one; columns matched by name. `source` adds the file name as the first column.
    Merge {
        source: bool,
        name: Option<String>,
    },
    /// One CSV into parts: every `rows` rows, into `parts` equal parts, or one per value of column `by`.
    Split {
        rows: Option<u64>,
        parts: Option<u64>,
        by: Option<usize>,
    },
    Sql {
        query: String,
    },
    /// A Parquet file as CSV (for the viewer to page through), with its schema.
    Parquet,
    Sqlite {
        query: Option<String>,
    },
    /// CSV Studio: count rows and index them.
    Index,
    Page {
        start: u64,
        count: usize,
        index: Option<String>,
    },
    Query {
        #[serde(default)]
        filters: Vec<Filter>,
        sort: Option<(usize, bool)>,
        columns: Option<Vec<usize>>,
        #[serde(default)]
        search: String,
    },
}

fn read_all(mut f: File) -> Result<Vec<u8>, Error> {
    let mut v = Vec::new();
    f.read_to_end(&mut v)?;
    Ok(v)
}

/// Runs a data job over the picked files. `tick(done, total)` reports files (or rows, for one big file).
pub fn run(
    op: &Op,
    files: Vec<(String, File)>,
    dir: &Path,
    cancel: &AtomicBool,
    mut tick: impl FnMut(usize, usize),
) -> Result<Out, Error> {
    if files.is_empty() {
        return user("Pick a file.");
    }
    let total = files.len();
    let unique = |seen: &mut std::collections::HashSet<String>, n: &str| {
        crate::archive::unique_name(n, seen)
    };
    match op {
        Op::ExcelToCsv { sheet, delim } => {
            let d = delim
                .as_deref()
                .and_then(|s| s.bytes().next())
                .unwrap_or(b',');
            let mut out = Vec::new();
            let mut seen = std::collections::HashSet::new();
            for (i, (name, f)) in files.into_iter().enumerate() {
                stop(cancel)?;
                let all = sheets(read_all(f)?)?;
                let one = all.len() == 1;
                let wanted: Vec<_> = match sheet.as_deref().map(str::trim).filter(|s| !s.is_empty())
                {
                    Some(s) => {
                        let hit: Vec<_> = all
                            .into_iter()
                            .filter(|(n, _)| n.eq_ignore_ascii_case(s))
                            .collect();
                        if hit.is_empty() {
                            return user(format!("{name} has no sheet called \"{s}\"."));
                        }
                        hit
                    }
                    None => all,
                };
                for (sn, rows) in wanted {
                    let file = unique(
                        &mut seen,
                        &if one {
                            format!("{}.csv", stem(&name))
                        } else {
                            format!("{} - {sn}.csv", stem(&name))
                        },
                    );
                    let path = dir.join(&file);
                    let mut w = csv::WriterBuilder::new()
                        .delimiter(d)
                        .flexible(true)
                        .from_writer(BufWriter::new(File::create(&path)?));
                    for r in &rows {
                        w.write_record(r).map_err(csv_err)?;
                    }
                    w.flush()?;
                    out.push((file, path, "text/csv"));
                }
                tick(i + 1, total);
            }
            Ok(Out {
                files: out,
                text: None,
            })
        }
        Op::ExcelToJson { sheet } => {
            let mut out = Vec::new();
            let mut seen = std::collections::HashSet::new();
            for (i, (name, f)) in files.into_iter().enumerate() {
                let all = sheets(read_all(f)?)?;
                let pick: Vec<_> = match sheet.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                    Some(s) => all
                        .into_iter()
                        .filter(|(n, _)| n.eq_ignore_ascii_case(s))
                        .collect(),
                    None => all,
                };
                if pick.is_empty() {
                    return user(format!("{name} has no sheet by that name."));
                }
                let v = if pick.len() == 1 {
                    rows_to_json(&pick[0].1)
                } else {
                    Value::Object(
                        pick.iter()
                            .map(|(n, r)| (n.clone(), rows_to_json(r)))
                            .collect(),
                    )
                };
                let file = unique(&mut seen, &format!("{}.json", stem(&name)));
                let path = dir.join(&file);
                std::fs::write(
                    &path,
                    serde_json::to_vec_pretty(&v).map_err(|e| Error::Engine(e.to_string()))?,
                )?;
                out.push((file, path, "application/json"));
                tick(i + 1, total);
            }
            Ok(Out {
                files: out,
                text: None,
            })
        }
        Op::ToExcel { name } => {
            let mut all = Vec::new();
            let first = files[0].0.clone();
            for (i, (n, f)) in files.into_iter().enumerate() {
                let rows = if ext(&n) == "json" {
                    let v: Value = serde_json::from_slice(&read_all(f)?)
                        .map_err(|e| Error::User(format!("{n} isn't valid JSON ({e}).")))?;
                    json_to_rows(&v)?
                } else if matches!(ext(&n).as_str(), "xlsx" | "xls" | "xlsm" | "xlsb" | "ods") {
                    all.extend(sheets(read_all(f)?)?);
                    tick(i + 1, total);
                    continue;
                } else {
                    csv_rows(f, cancel)?
                };
                all.push((stem(&n).to_string(), rows));
                tick(i + 1, total);
            }
            let file = format!(
                "{}.xlsx",
                name.as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or(stem(&first))
            );
            let file = unique(&mut Default::default(), &file);
            let path = dir.join(&file);
            write_xlsx(&path, &all, cancel)?;
            Ok(Out {
                files: vec![(
                    file,
                    path,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )],
                text: None,
            })
        }
        Op::ExcelInfo => {
            let (name, f) = files.into_iter().next().unwrap();
            let all = sheets(read_all(f)?)?;
            let list: Vec<Value> = all
                .iter()
                .map(|(n, rows)| json!({ "name": n, "rows": rows.len(), "cols": rows.iter().map(Vec::len).max().unwrap_or(0) }))
                .collect();
            // The sheets as CSV files in the cache, for the viewer to page through.
            let mut out = Vec::new();
            let mut seen = std::collections::HashSet::new();
            for (n, rows) in &all {
                let file = unique(&mut seen, &format!("{} - {n}.csv", stem(&name)));
                let path = dir.join(&file);
                save_csv(&path, rows)?;
                out.push((file, path, "text/csv"));
            }
            Ok(Out {
                files: out,
                text: Some(Value::Array(list).to_string()),
            })
        }
        Op::Merge { source, name } => {
            let mut head: Vec<String> = Vec::new();
            let mut tables = Vec::new();
            for (i, (n, f)) in files.into_iter().enumerate() {
                let rows = {
                    let (mut rd, _, _) = open_csv(f)?;
                    let mut v = Vec::new();
                    let mut rec_ = csv::StringRecord::new();
                    while rd.read_record(&mut rec_).map_err(csv_err)? {
                        if !(rec_.len() == 1 && rec_[0].is_empty()) {
                            v.push(rec(&rec_));
                        }
                        if v.len().is_multiple_of(65_536) {
                            stop(cancel)?;
                        }
                    }
                    v
                };
                if let Some(h) = rows.first() {
                    for c in h {
                        if !head.iter().any(|x| x.trim().eq_ignore_ascii_case(c.trim())) {
                            head.push(c.trim().to_string());
                        }
                    }
                }
                tables.push((n, rows));
                tick(i + 1, total);
            }
            let file = format!(
                "{}.csv",
                name.as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("merged")
            );
            let file = unique(&mut Default::default(), &file);
            let path = dir.join(&file);
            let mut w = writer(&path)?;
            let mut top = head.clone();
            if *source {
                top.insert(0, "source file".into());
            }
            w.write_record(&top).map_err(csv_err)?;
            let mut count = 0usize;
            for (n, rows) in &tables {
                let Some((h, body)) = rows.split_first() else {
                    continue;
                };
                let at: Vec<Option<usize>> = head
                    .iter()
                    .map(|c| h.iter().position(|x| x.trim().eq_ignore_ascii_case(c)))
                    .collect();
                for r in body {
                    let mut row: Vec<&str> = at
                        .iter()
                        .map(|p| p.and_then(|i| r.get(i)).map_or("", String::as_str))
                        .collect();
                    if *source {
                        row.insert(0, n);
                    }
                    w.write_record(row).map_err(csv_err)?;
                    count += 1;
                }
            }
            w.flush()?;
            Ok(Out {
                files: vec![(file, path, "text/csv")],
                text: Some(format!(
                    "{count} rows from {} files, {} columns.",
                    tables.len(),
                    head.len()
                )),
            })
        }
        Op::Split { rows, parts, by } => {
            let (name, f) = files.into_iter().next().unwrap();
            let (mut rd, _, _) = open_csv(f)?;
            let mut rec_ = csv::StringRecord::new();
            let mut head: Option<Vec<String>> = None;
            let mut seen = std::collections::HashSet::new();
            let mut out: Vec<Made> = Vec::new();
            if let Some(c) = by {
                let mut writers: HashMap<String, (csv::Writer<BufWriter<File>>, usize)> =
                    HashMap::new();
                while rd.read_record(&mut rec_).map_err(csv_err)? {
                    if rec_.len() == 1 && rec_[0].is_empty() {
                        continue;
                    }
                    let Some(h) = &head else {
                        if *c >= rec_.len() {
                            return user("That column isn't in the file.");
                        }
                        head = Some(rec(&rec_));
                        continue;
                    };
                    let key = rec_.get(*c).unwrap_or("").trim().to_string();
                    if !writers.contains_key(&key) {
                        if writers.len() >= 1000 {
                            return user(
                                "That column has over 1,000 different values; split by a column with fewer.",
                            );
                        }
                        let label = if key.is_empty() {
                            "(blank)".to_string()
                        } else {
                            key.clone()
                        };
                        let file = unique(&mut seen, &format!("{} - {label}.csv", stem(&name)));
                        let path = dir.join(&file);
                        let mut w = writer(&path)?;
                        w.write_record(h).map_err(csv_err)?;
                        out.push((file, path, "text/csv"));
                        writers.insert(key.clone(), (w, out.len() - 1));
                    }
                    writers
                        .get_mut(&key)
                        .unwrap()
                        .0
                        .write_record(&rec_)
                        .map_err(csv_err)?;
                }
                for (w, _) in writers.values_mut() {
                    w.flush()?;
                }
            } else {
                // Equal parts need the row count first, so the file is read into memory (CSV text only).
                let all: Vec<Vec<String>> = {
                    let mut v = Vec::new();
                    while rd.read_record(&mut rec_).map_err(csv_err)? {
                        if !(rec_.len() == 1 && rec_[0].is_empty()) {
                            v.push(rec(&rec_));
                        }
                    }
                    v
                };
                let Some((h, body)) = all.split_first() else {
                    return user("This file is empty.");
                };
                let size = match (rows, parts) {
                    (Some(r), _) if *r > 0 => *r as usize,
                    (_, Some(p)) if *p > 0 => body.len().div_ceil(*p as usize).max(1),
                    _ => return user("Say how many rows each part has, or how many parts."),
                };
                if body.len().div_ceil(size) > 10_000 {
                    return user("That makes over 10,000 files; use bigger parts.");
                }
                for (k, chunk) in body.chunks(size).enumerate() {
                    stop(cancel)?;
                    let file = unique(&mut seen, &format!("{} - part {}.csv", stem(&name), k + 1));
                    let path = dir.join(&file);
                    let mut w = writer(&path)?;
                    w.write_record(h).map_err(csv_err)?;
                    for r in chunk {
                        w.write_record(r).map_err(csv_err)?;
                    }
                    w.flush()?;
                    out.push((file, path, "text/csv"));
                }
            }
            if head.is_none() && by.is_some() {
                return user("This file is empty.");
            }
            let n = out.len();
            Ok(Out {
                files: out,
                text: Some(format!("{n} {}.", if n == 1 { "file" } else { "files" })),
            })
        }
        Op::Sql { query } => sql_over_csv(files, query, dir, cancel),
        Op::Parquet => {
            let (name, f) = files.into_iter().next().unwrap();
            let file = format!("{}.csv", stem(&name));
            let path = dir.join(&file);
            let info = parquet_to_csv(f, &path, cancel, |n| tick(n as usize, 0))?;
            Ok(Out {
                files: vec![(file, path, "text/csv")],
                text: Some(info.to_string()),
            })
        }
        Op::Sqlite { query } => {
            let (_, f) = files.into_iter().next().unwrap();
            sqlite(f, query.as_deref(), dir, cancel)
        }
        Op::Index => {
            let (_, f) = files.into_iter().next().unwrap();
            let o = index(f, dir, cancel, |r| tick(r as usize, 0))?;
            Ok(Out {
                files: vec![],
                text: Some(serde_json::to_string(&o).map_err(|e| Error::Engine(e.to_string()))?),
            })
        }
        Op::Page {
            start,
            count,
            index,
        } => {
            let (_, f) = files.into_iter().next().unwrap();
            let v = page(f, index.as_deref().map(Path::new), *start, *count)?;
            Ok(Out {
                files: vec![],
                text: Some(v.to_string()),
            })
        }
        Op::Query {
            filters,
            sort,
            columns,
            search,
        } => {
            let (_, f) = files.into_iter().next().unwrap();
            let o = query(
                f,
                dir,
                filters,
                *sort,
                columns.as_deref(),
                search,
                cancel,
                |r| tick(r as usize, 0),
            )?;
            Ok(Out {
                files: vec![],
                text: Some(serde_json::to_string(&o).map_err(|e| Error::Engine(e.to_string()))?),
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("utk-data-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }
    fn file(dir: &Path, name: &str, bytes: &[u8]) -> File {
        let p = dir.join(name);
        std::fs::write(&p, bytes).unwrap();
        File::open(p).unwrap()
    }
    static NO: AtomicBool = AtomicBool::new(false);

    #[test]
    fn encodings_and_separators() {
        // UTF-8 BOM, UTF-16 LE, Latin-1 with semicolons.
        let mut u16 = vec![0xFF, 0xFE];
        for c in "a\tb\r\nné\t2\r\n".encode_utf16() {
            u16.extend(c.to_le_bytes());
        }
        let cases: Vec<(Vec<u8>, &str, &str)> = vec![
            (b"\xEF\xBB\xBFa,b\nn\xC3\xA9,2\n".to_vec(), "UTF-8", ","),
            (u16, "UTF-16LE", "\t"),
            (b"a;b\nn\xE9;2\n".to_vec(), "windows-1252", ";"),
        ];
        for (bytes, enc, delim) in cases {
            let (mut rd, d, e) = open_csv(Cursor::new(bytes)).unwrap();
            assert_eq!((e, (d as char).to_string().as_str()), (enc, delim));
            let rows: Vec<Vec<String>> = rd.records().map(|r| rec(&r.unwrap())).collect();
            assert_eq!(rows, vec![vec!["a", "b"], vec!["né", "2"]], "{enc}");
        }
    }

    #[test]
    fn index_and_pages_match_a_straight_read() {
        let dir = tmp("index");
        let mut s = String::from("id,name\n");
        for i in 0..1000 {
            s.push_str(&format!("{i},\"line\nbreak {i}\"\n"));
        }
        // Latin-1 semicolon version too: paged from the UTF-8 copy.
        let latin: Vec<u8> = s
            .replace(',', ";")
            .replace("line", "lïne")
            .chars()
            .map(|c| c as u32 as u8)
            .collect();
        for (name, bytes) in [("plain.csv", s.as_bytes().to_vec()), ("latin.csv", latin)] {
            let o = index(file(&dir, name, &bytes), &dir, &NO, |_| {}).unwrap();
            assert_eq!(o.rows, 1000);
            assert_eq!(o.head, vec!["id", "name"]);
            let src = o.copy.clone().map(PathBuf::from).unwrap_or(dir.join(name));
            let p = page(File::open(&src).unwrap(), Some(Path::new(&o.index)), 777, 3).unwrap();
            let rows = p["rows"].as_array().unwrap();
            assert_eq!(rows.len(), 3);
            assert_eq!(rows[0][0], "777");
            assert!(
                rows[0][1].as_str().unwrap().ends_with("break 777"),
                "{name}"
            );
            let first = page(File::open(dir.join(name)).unwrap(), None, 0, 2).unwrap();
            assert_eq!(first["rows"][1][0], "1");
            assert_eq!(first["meta"]["head"][0], "id");
        }
    }

    #[test]
    fn query_filters_sorts_and_picks_columns() {
        let dir = tmp("query");
        let csv = "name,age,city\nAna,34,Pune\nRavi,17,Pune\nMia,28,Goa\nLeo,41,pune\n";
        let f = vec![
            Filter {
                col: 1,
                op: ">=".into(),
                value: "18".into(),
            },
            Filter {
                col: 2,
                op: "=".into(),
                value: "PUNE".into(),
            },
        ];
        let o = query(
            Cursor::new(csv),
            &dir,
            &f,
            Some((1, true)),
            Some(&[0, 1]),
            "",
            &NO,
            |_| {},
        )
        .unwrap();
        assert_eq!(o.rows, 2);
        assert_eq!(
            std::fs::read_to_string(o.copy.unwrap()).unwrap(),
            "name,age\nLeo,41\nAna,34\n"
        );
    }

    #[test]
    fn xlsx_round_trip_keeps_types_and_text() {
        let dir = tmp("xlsx");
        let rows = vec![
            vec!["zip".to_string(), "qty".into(), "ok".into(), "note".into()],
            vec![
                "01310".into(),
                "12.5".into(),
                "TRUE".into(),
                "a, \"b\"".into(),
            ],
            vec!["".into(), "-3".into(), "false".into(), "Ünïcode".into()],
        ];
        let p = dir.join("t.xlsx");
        write_xlsx(&p, &[("Data".into(), rows.clone())], &NO).unwrap();
        let back = sheets(std::fs::read(&p).unwrap()).unwrap();
        assert_eq!(back[0].0, "Data");
        assert_eq!(back[0].1[1], vec!["01310", "12.5", "TRUE", "a, \"b\""]);
        assert_eq!(back[0].1[2], vec!["", "-3", "FALSE", "Ünïcode"]);
        let j = rows_to_json(&back[0].1);
        assert_eq!(j[0]["zip"], "01310");
        assert_eq!(j[0]["qty"], 12.5);
        assert_eq!(j[0]["ok"], true);
    }

    #[test]
    fn excel_dates() {
        assert_eq!(excel_date(46_370.0), "2026-12-14");
        assert_eq!(excel_date(46_370.395_833_333), "2026-12-14 09:30");
        assert_eq!(excel_date(0.75), "18:00");
    }

    #[test]
    fn sql_over_two_csvs() {
        let dir = tmp("sql");
        let a = file(
            &dir,
            "Sales 2026.csv",
            b"region,amount\nNorth,10\nSouth,5\nNorth,7.5\n",
        );
        let b = file(
            &dir,
            "regions.csv",
            b"region,manager\nNorth,Ana\nSouth,Ravi\n",
        );
        let out = run(
            &Op::Sql { query: "SELECT s.region, sum(amount) AS total, manager FROM sales_2026 s JOIN regions USING(region) GROUP BY 1 ORDER BY total DESC".into() },
            vec![("Sales 2026.csv".into(), a), ("regions.csv".into(), b)],
            &dir,
            &NO,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(
            std::fs::read_to_string(&out.files[0].1).unwrap(),
            "region,total,manager\nNorth,17.5,Ana\nSouth,5,Ravi\n"
        );
        let bad = run(
            &Op::Sql {
                query: "DELETE FROM regions".into(),
            },
            vec![("regions.csv".into(), file(&dir, "r2.csv", b"a\n1\n"))],
            &dir,
            &NO,
            |_, _| {},
        );
        assert!(matches!(bad, Err(Error::User(_))));
    }

    #[test]
    fn merge_by_name_and_split() {
        let dir = tmp("merge");
        let a = file(&dir, "a.csv", b"id,name\n1,Ana\n");
        let b = file(&dir, "b.csv", b"Name;ID;city\nRavi;2;Goa\n");
        let out = run(
            &Op::Merge {
                source: true,
                name: None,
            },
            vec![("a.csv".into(), a), ("b.csv".into(), b)],
            &dir,
            &NO,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(
            std::fs::read_to_string(&out.files[0].1).unwrap(),
            "source file,id,name,city\na.csv,1,Ana,\nb.csv,2,Ravi,Goa\n"
        );
        let s = file(&dir, "s.csv", b"k,v\nx,1\ny,2\nx,3\n");
        let out = run(
            &Op::Split {
                rows: None,
                parts: None,
                by: Some(0),
            },
            vec![("s.csv".into(), s)],
            &dir,
            &NO,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(out.files.len(), 2);
        assert_eq!(
            std::fs::read_to_string(&out.files[0].1).unwrap(),
            "k,v\nx,1\nx,3\n"
        );
        let s = file(&dir, "s2.csv", b"k\n1\n2\n3\n4\n5\n");
        let out = run(
            &Op::Split {
                rows: None,
                parts: Some(2),
                by: None,
            },
            vec![("s2.csv".into(), s)],
            &dir,
            &NO,
            |_, _| {},
        )
        .unwrap();
        assert_eq!(
            std::fs::read_to_string(&out.files[1].1).unwrap(),
            "k\n4\n5\n"
        );
    }

    #[test]
    fn sqlite_lists_and_queries_read_only() {
        let dir = tmp("sqlite");
        let p = dir.join("in.db");
        let db = rusqlite::Connection::open(&p).unwrap();
        db.execute_batch("CREATE TABLE people(id INTEGER, name TEXT); INSERT INTO people VALUES (1,'Ana'),(2,'Ravi');").unwrap();
        drop(db);
        let o = sqlite(File::open(&p).unwrap(), None, &dir, &NO).unwrap();
        let v: Value = serde_json::from_str(&o.text.unwrap()).unwrap();
        assert_eq!(v["tables"][0]["rows"], 2);
        let o = sqlite(
            File::open(&p).unwrap(),
            Some("SELECT name FROM people ORDER BY id DESC"),
            &dir,
            &NO,
        )
        .unwrap();
        assert_eq!(
            std::fs::read_to_string(&o.files[0].1).unwrap(),
            "name\nRavi\nAna\n"
        );
        assert!(
            sqlite(
                File::open(&p).unwrap(),
                Some("DROP TABLE people"),
                &dir,
                &NO
            )
            .is_err()
        );
        assert!(
            sqlite(
                file(&dir, "x.db", b"not a database at all"),
                None,
                &dir,
                &NO
            )
            .is_err()
        );
    }

    #[test]
    fn parquet_reads_to_csv() {
        use parquet::data_type::{ByteArray, ByteArrayType, Int64Type};
        use parquet::file::writer::SerializedFileWriter;
        let dir = tmp("parquet");
        let p = dir.join("t.parquet");
        let schema = std::sync::Arc::new(
            parquet::schema::parser::parse_message_type(
                "message t { required int64 id; optional binary name (UTF8); }",
            )
            .unwrap(),
        );
        let mut fw =
            SerializedFileWriter::new(File::create(&p).unwrap(), schema, Default::default())
                .unwrap();
        let mut rg = fw.next_row_group().unwrap();
        let mut c = rg.next_column().unwrap().unwrap();
        c.typed::<Int64Type>()
            .write_batch(&[1, 2], None, None)
            .unwrap();
        c.close().unwrap();
        let mut c = rg.next_column().unwrap().unwrap();
        c.typed::<ByteArrayType>()
            .write_batch(&[ByteArray::from("Ana, Lima")], Some(&[1, 0]), None)
            .unwrap();
        c.close().unwrap();
        rg.close().unwrap();
        fw.close().unwrap();
        let out = dir.join("t.csv");
        let info = parquet_to_csv(File::open(&p).unwrap(), &out, &NO, |_| {}).unwrap();
        assert_eq!(
            std::fs::read_to_string(&out).unwrap(),
            "id,name\n1,\"Ana, Lima\"\n2,\n"
        );
        assert_eq!(info["rows"], 2);
        assert_eq!(info["columns"][0]["type"], "integer");
        assert_eq!(info["columns"][1]["type"], "text");
        assert!(
            parquet_to_csv(file(&dir, "no.parquet", b"not parquet"), &out, &NO, |_| {}).is_err()
        );
    }

    #[test]
    fn numbers() {
        assert_eq!(num("1,234.50"), Some(1234.5));
        assert_eq!(num("$12"), Some(12.0));
        assert_eq!(num("1e3"), Some(1000.0));
        assert_eq!(num("12abc"), None);
        assert_eq!(num("1,2"), None);
    }
}
