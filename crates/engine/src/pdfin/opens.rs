//! Files people receive but can't open on a phone, read with the same builder as Word and EPUB:
//! - **WhatsApp chat exports** (.txt, or the .zip with media) laid out as a readable PDF with a summary.
//! - **Emails** (EML, Outlook MSG, MBOX mailboxes) as a PDF, with their attachments.
//! - **Kindle MOBI books** turned into EPUB.

use std::collections::HashMap;
use std::io::{Cursor, Read as _, Write as _};

use super::{
    Build, KEEP, Tok, attr, decode_text, esc_html, html, local, squash_ws, text_to_blocks, tokens,
};
use crate::Error;
use crate::doc::{Block, Doc};
use crate::pdf::{Out, stem, user};

/// The finished PDF for a built document.
fn render(build: Build, title: &str) -> Result<Vec<u8>, Error> {
    crate::doc::render(&Doc {
        page: "a4".into(),
        landscape: false,
        margin_mm: 16.0,
        blocks: build.blocks,
        footer: String::new(),
        title: title.into(),
        background: String::new(),
        border: String::new(),
    })
}

/// A file name that is safe on every system.
fn file_name(s: &str, fallback: &str) -> String {
    let clean: String = s
        .chars()
        .map(|c| {
            if "/\\:*?\"<>|".contains(c) || c.is_control() {
                ' '
            } else {
                c
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let clean: String = clean.chars().take(80).collect();
    if clean.is_empty() {
        fallback.into()
    } else {
        clean
    }
}

fn mime_of(name: &str) -> &'static str {
    match name
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "pdf" => "application/pdf",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "txt" => "text/plain",
        "csv" => "text/csv",
        "html" | "htm" => "text/html",
        "zip" => "application/zip",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "ics" => "text/calendar",
        "vcf" => "text/vcard",
        "mp3" => "audio/mpeg",
        "mp4" => "video/mp4",
        "eml" => "message/rfc822",
        _ => "application/octet-stream",
    }
}

/// A picture shrunk for a document: at most 900 pixels across, as JPEG.
fn small_picture(b: &[u8]) -> Option<Vec<u8>> {
    let img = crate::image::decode(b).ok()?;
    let img = img.thumbnail(900, 900).to_rgba8();
    crate::image::encode_rgba(&img, crate::image::Format::Jpg, 78, "#ffffff").ok()
}

// ---------- WhatsApp chats ----------

/// One line that starts a message: its date and time as written, the hour (0–23), and the rest of the line.
/// Android: "12/03/2024, 10:15 - Ann: Hi"; iPhone: "[12/03/24, 10:15:22 PM] Ann: Hi".
fn chat_head(line: &str) -> Option<(String, String, u32, &str)> {
    let l = line.trim_start_matches(['\u{200e}', '\u{200f}', '\u{feff}', ' ']);
    let (l, ios) = match l.strip_prefix('[') {
        Some(r) => (r, true),
        None => (l, false),
    };
    let b = l.as_bytes();
    let mut i = 0;
    let mut sep = 0u8;
    for part in 0..3 {
        let st = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        if i == st || i - st > 4 {
            return None;
        }
        if part < 2 {
            let c = *b.get(i)?;
            if !matches!(c, b'/' | b'.' | b'-') || (sep != 0 && c != sep) {
                return None;
            }
            sep = c;
            i += 1;
        }
    }
    let date = &l[..i];
    let rest = l[i..]
        .strip_prefix(',')
        .unwrap_or(&l[i..])
        .trim_start_matches(' ');
    let t = rest.as_bytes();
    let mut j = 0;
    while j < t.len() && t[j].is_ascii_digit() {
        j += 1;
    }
    if j == 0 || j > 2 || t.get(j) != Some(&b':') {
        return None;
    }
    let mut hour: u32 = rest[..j].parse().ok()?;
    let digits = |from: usize| {
        let mut k = from;
        while k < t.len() && t[k].is_ascii_digit() {
            k += 1;
        }
        (k - from == 2).then_some(k)
    };
    j = digits(j + 1)?;
    if t.get(j) == Some(&b':') {
        j = digits(j + 1)?;
    }
    let mut end = j;
    let after = &rest[j..];
    let spaced = after.trim_start_matches([' ', '\u{a0}', '\u{202f}']);
    let low = spaced.to_ascii_lowercase();
    for (pat, pm) in [("a.m.", false), ("p.m.", true), ("am", false), ("pm", true)] {
        if low.starts_with(pat) {
            if pm && hour < 12 {
                hour += 12;
            } else if !pm && hour == 12 {
                hour = 0;
            }
            end = j + (after.len() - spaced.len()) + pat.len();
            break;
        }
    }
    let tail = &rest[end..];
    let body = if ios {
        tail.strip_prefix(']')?.trim_start_matches(' ')
    } else {
        tail.strip_prefix(" - ")
            .or_else(|| tail.strip_prefix(" – "))?
    };
    (hour < 24).then(|| (date.to_string(), rest[..end].to_string(), hour, body))
}

struct Msg {
    date: String,
    time: String,
    hour: u32,
    who: Option<String>,
    text: String,
}

fn chat_messages(s: &str) -> Vec<Msg> {
    let mut out: Vec<Msg> = Vec::new();
    for line in s.lines() {
        match chat_head(line) {
            Some((date, time, hour, body)) => {
                let (who, text) = match body.split_once(": ") {
                    Some((w, t)) if !w.is_empty() && w.chars().count() <= 60 => {
                        (Some(w.trim_start_matches('\u{200e}').to_string()), t)
                    }
                    _ => (None, body),
                };
                out.push(Msg {
                    date,
                    time,
                    hour,
                    who,
                    text: text.to_string(),
                });
            }
            None => {
                if let Some(m) = out.last_mut() {
                    m.text.push('\n');
                    m.text.push_str(line);
                }
            }
        }
    }
    out
}

/// The file a message attaches, if the export holds it: "<attached: x.jpg>" or "x.jpg (file attached)".
fn attached<'a>(text: &'a str, media: &HashMap<String, usize>) -> Option<(&'a str, &'a str)> {
    let t = text.trim_start_matches('\u{200e}');
    let (first, rest) = t.split_once('\n').unwrap_or((t, ""));
    let name = match first.strip_prefix("<attached: ") {
        Some(r) => r.trim_end().strip_suffix('>')?,
        None => first.split(' ').next()?,
    };
    media.contains_key(name).then_some((name, rest))
}

const INKS: [&str; 6] = ["1F6F5C", "9A4A0E", "3B4CC0", "9B2C6B", "5B6B00", "6A3FA0"];

/// "WhatsApp Chat with Ann.txt" → "Chat with Ann".
fn chat_title(name: &str) -> String {
    let s = stem(name);
    for p in [
        "WhatsApp Chat with ",
        "WhatsApp Chat - ",
        "WhatsApp-Chat mit ",
        "Chat de WhatsApp con ",
    ] {
        if let Some(r) = s.strip_prefix(p) {
            return format!("Chat with {r}");
        }
    }
    s.to_string()
}

pub(super) fn chat(b: &mut Build, name: &str, bytes: &[u8]) -> Result<String, Error> {
    let mut media = HashMap::new();
    let mut zip = None;
    let text = if bytes.starts_with(b"PK") {
        let mut z = super::open_zip(bytes, "chat export")?;
        let mut txt: Option<(usize, u64)> = None;
        for i in 0..z.len() {
            let Ok(e) = z.by_index(i) else { continue };
            let Ok(full) = e.name() else { continue };
            let n = full.rsplit('/').next().unwrap_or("").to_string();
            if n.to_ascii_lowercase().ends_with(".txt") && txt.is_none_or(|t| e.size() > t.1) {
                txt = Some((i, e.size()));
            }
            media.insert(n, i);
        }
        let Some((i, _)) = txt else {
            return user(
                "This ZIP has no chat in it. Export the chat from WhatsApp again (More > Export chat).",
            );
        };
        let mut v = Vec::new();
        z.by_index(i)
            .map_err(|e| Error::User(e.to_string()))?
            .take(256 << 20)
            .read_to_end(&mut v)?;
        zip = Some(z);
        decode_text(&v)
    } else {
        decode_text(bytes)
    };
    let msgs = chat_messages(&text);
    let said = msgs.iter().filter(|m| m.who.is_some()).count();
    if said == 0 {
        return user(
            "This isn't a WhatsApp chat export. In WhatsApp, open the chat, tap More > Export chat, and pick the .txt or .zip it makes.",
        );
    }
    // The summary.
    let mut people: Vec<(String, usize, usize, usize)> = Vec::new();
    let mut days: HashMap<&str, usize> = HashMap::new();
    let mut hours = [0usize; 24];
    for m in &msgs {
        let Some(w) = &m.who else { continue };
        let k = match people.iter().position(|p| &p.0 == w) {
            Some(k) => k,
            None => {
                people.push((w.clone(), 0, 0, 0));
                people.len() - 1
            }
        };
        let p = &mut people[k];
        p.1 += 1;
        if attached(&m.text, &media).is_some() || m.text.contains("<Media omitted>") {
            p.3 += 1;
        } else {
            p.2 += m.text.split_whitespace().count();
        }
        *days.entry(m.date.as_str()).or_default() += 1;
        hours[m.hour as usize] += 1;
    }
    let ink: HashMap<String, &str> = people
        .iter()
        .enumerate()
        .map(|(k, p)| (p.0.clone(), INKS[k % INKS.len()]))
        .collect();
    let mut ranked = people.clone();
    ranked.sort_by_key(|p| std::cmp::Reverse(p.1));
    let title = chat_title(name);
    b.heading(1, &title);
    let first = msgs.first().map(|m| m.date.as_str()).unwrap_or("");
    let last = msgs.last().map(|m| m.date.as_str()).unwrap_or("");
    b.para(&format!(
        "{said} messages from {} {}, {first} to {last}.",
        people.len(),
        if people.len() == 1 {
            "person"
        } else {
            "people"
        }
    ));
    let mut rows = vec![vec![
        "Person".to_string(),
        "Messages".into(),
        "Words".into(),
        "Media".into(),
    ]];
    rows.extend(ranked.iter().map(|p| {
        vec![
            p.0.clone(),
            p.1.to_string(),
            p.2.to_string(),
            p.3.to_string(),
        ]
    }));
    b.table(rows, true);
    if let Some((day, n)) = days.iter().max_by(|a, b| a.1.cmp(b.1).then(b.0.cmp(a.0))) {
        let h = (0..24).max_by_key(|&h| hours[h]).unwrap_or(0);
        b.para(&format!(
            "Busiest day: {day}, with {n} messages. Most active hour: {h:02}:00 to {:02}:00.",
            (h + 1) % 24
        ));
    }
    b.brk();
    // The chat.
    let mut day = String::new();
    let mut pictures = 0usize;
    for m in &msgs {
        if m.date != day {
            day = m.date.clone();
            b.blocks.push(Block::Text {
                text: day.clone(),
                size: 8.5,
                bold: true,
                color: "777777".into(),
                align: "center".into(),
                gap: 4.0,
            });
        }
        let Some(who) = &m.who else {
            b.blocks.push(Block::Text {
                text: m.text.trim_start_matches('\u{200e}').trim().to_string(),
                size: 8.0,
                bold: false,
                color: "888888".into(),
                align: "center".into(),
                gap: 4.0,
            });
            continue;
        };
        b.blocks.push(Block::Text {
            text: format!("{who}   {}", m.time),
            size: 8.0,
            bold: true,
            color: ink.get(who).copied().unwrap_or("333333").into(),
            align: String::new(),
            gap: 1.0,
        });
        let mut body = m.text.as_str();
        if let Some((file, rest)) = attached(&m.text, &media) {
            let shown = match (&mut zip, media.get(file)) {
                (Some(z), Some(&i)) if pictures < 1500 && is_picture(file) => {
                    let mut v = Vec::new();
                    let read = z
                        .by_index(i)
                        .ok()
                        .map(|e| e.take(40 << 20).read_to_end(&mut v).is_ok())
                        .unwrap_or(false);
                    match small_picture(&v).filter(|_| read) {
                        Some(p) => {
                            b.picture(&p, 70.0);
                            pictures += 1;
                            true
                        }
                        None => false,
                    }
                }
                _ => false,
            };
            if !shown {
                b.text(
                    &format!("[{}: {file}]", media_kind(file)),
                    8.5,
                    false,
                    "777777",
                );
            }
            body = rest;
        }
        let body = body.trim_start_matches('\u{200e}');
        if !body.trim().is_empty() {
            b.blocks.push(Block::Text {
                text: body.trim_end().to_string(),
                size: 10.0,
                bold: false,
                color: String::new(),
                align: String::new(),
                gap: 5.0,
            });
        }
    }
    Ok(title)
}

fn is_picture(f: &str) -> bool {
    matches!(
        f.rsplit('.')
            .next()
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "jpg" | "jpeg" | "png" | "webp" | "gif"
    )
}

fn media_kind(f: &str) -> &'static str {
    match f
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "opus" | "m4a" | "mp3" | "aac" | "ogg" => "voice note or audio",
        "mp4" | "3gp" | "mov" => "video",
        "webp" => "sticker",
        "vcf" => "contact",
        "jpg" | "jpeg" | "png" | "gif" => "photo",
        _ => "file",
    }
}

// ---------- emails ----------

/// One email read for the PDF: its header lines, its body, its inline pictures by Content-ID, and its attachments.
#[derive(Default)]
struct Mail {
    subject: String,
    heads: Vec<(String, String)>,
    html: Option<String>,
    text: Option<String>,
    inline: HashMap<String, Vec<u8>>,
    files: Vec<(String, Vec<u8>)>,
}

fn addresses(l: Option<mail_parser::AddressList>) -> String {
    l.map(|l| {
        l.mailboxes()
            .map(|m| match (m.name(), m.address()) {
                (Some(n), Some(a)) if n != a => format!("{n} <{a}>"),
                (_, Some(a)) => a.to_string(),
                (Some(n), None) => n.to_string(),
                _ => String::new(),
            })
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(", ")
    })
    .unwrap_or_default()
}

fn read_eml(m: &mail_parser::Message) -> Mail {
    let mut out = Mail {
        subject: m.subject().unwrap_or("").trim().to_string(),
        ..Default::default()
    };
    for (k, v) in [
        ("From", addresses(m.from())),
        ("To", addresses(m.to())),
        ("Cc", addresses(m.cc())),
        ("Date", m.date().map(|d| d.to_rfc822()).unwrap_or_default()),
    ] {
        if !v.is_empty() {
            out.heads.push((k.into(), v));
        }
    }
    out.html = m.body_html(0).map(|s| s.into_owned());
    out.text = m.body_text(0).map(|s| s.into_owned());
    for p in m.parts() {
        if let Some(id) = p.content_id() {
            out.inline.insert(
                id.trim_matches(['<', '>']).to_string(),
                p.decoded().into_owned(),
            );
        }
    }
    for (k, a) in m.attachments().enumerate() {
        let inline = a.content_id().is_some() && a.attachment_name().is_none();
        if inline {
            continue;
        }
        let name = match (a.attachment_name(), a.nested()) {
            (Some(n), _) => n.to_string(),
            (None, Some(n)) => format!("{}.eml", n.subject().unwrap_or("message")),
            (None, None) => format!("attachment {}", k + 1),
        };
        out.files.push((name, a.decoded().into_owned()));
    }
    out
}

type Cfb<'a> = cfb::CompoundFile<Cursor<&'a [u8]>>;

/// A stream of an Outlook file, at most `cap` bytes.
fn stream(cf: &mut Cfb, path: &str, cap: u64) -> Option<Vec<u8>> {
    let mut s = cf.open_stream(path).ok()?;
    let mut v = Vec::new();
    s.by_ref().take(cap).read_to_end(&mut v).ok()?;
    Some(v)
}

fn utf16(v: &[u8]) -> String {
    let u: Vec<u16> = v
        .as_chunks::<2>()
        .0
        .iter()
        .map(|c| u16::from_le_bytes(*c))
        .collect();
    String::from_utf16_lossy(&u)
        .trim_end_matches('\0')
        .to_string()
}

/// A text property: UTF-16 (…001F) or the sender's code page (…001E).
fn prop(cf: &mut Cfb, base: &str, id: &str) -> Option<String> {
    if let Some(v) = stream(cf, &format!("{base}__substg1.0_{id}001F"), 16 << 20) {
        return Some(utf16(&v));
    }
    stream(cf, &format!("{base}__substg1.0_{id}001E"), 16 << 20).map(|v| {
        encoding_rs::WINDOWS_1252
            .decode(&v)
            .0
            .trim_end_matches('\0')
            .to_string()
    })
}

/// An Outlook .msg (a compound file of named property streams).
fn read_msg(b: &[u8]) -> Result<Mail, Error> {
    let mut cf = cfb::CompoundFile::open(Cursor::new(b))
        .map_err(|_| Error::User("This Outlook file is damaged.".into()))?;
    let cf = &mut cf;
    let mut m = Mail {
        subject: prop(cf, "/", "0037").unwrap_or_default(),
        ..Default::default()
    };
    let addr = prop(cf, "/", "0C1F").or_else(|| prop(cf, "/", "5D01"));
    let from = match (prop(cf, "/", "0C1A"), addr) {
        (Some(n), Some(a)) if n != a && a.contains('@') => format!("{n} <{a}>"),
        (Some(n), _) => n,
        (None, Some(a)) => a,
        _ => String::new(),
    };
    let to = prop(cf, "/", "0E04").unwrap_or_default();
    let cc = prop(cf, "/", "0E03").unwrap_or_default();
    for (k, v) in [("From", from), ("To", to), ("Cc", cc)] {
        if !v.is_empty() {
            m.heads.push((k.into(), v));
        }
    }
    m.text = prop(cf, "/", "1000");
    m.html = stream(cf, "/__substg1.0_10130102", 64 << 20).map(|v| decode_text(&v));
    // The date sent, from the fixed-size properties (a FILETIME).
    if let Some(p) = stream(cf, "/__properties_version1.0", 1 << 20) {
        let when = p
            .get(32..)
            .unwrap_or(&[])
            .as_chunks::<16>()
            .0
            .iter()
            .find_map(|e| {
                let tag = u32::from_le_bytes([e[0], e[1], e[2], e[3]]);
                matches!(tag, 0x0039_0040 | 0x0E06_0040).then(|| {
                    u64::from_le_bytes([e[8], e[9], e[10], e[11], e[12], e[13], e[14], e[15]])
                })
            });
        if let Some(ft) = when.filter(|&t| t > 0) {
            let unix = (ft / 10_000_000) as i64 - 11_644_473_600;
            let d = crate::exifdate::format(unix).replacen(':', "-", 2);
            m.heads
                .push(("Date".into(), format!("{} UTC", d.get(..16).unwrap_or(&d))));
        }
    }
    let storages: Vec<String> = cf
        .read_root_storage()
        .filter(|e| e.is_storage() && e.name().starts_with("__attach_version1.0_"))
        .map(|e| e.name().to_string())
        .collect();
    for (k, s) in storages.into_iter().enumerate() {
        let base = format!("/{s}/");
        let name = prop(cf, &base, "3707")
            .or_else(|| prop(cf, &base, "3704"))
            .unwrap_or_else(|| format!("attachment {}", k + 1));
        let cid = prop(cf, &base, "3712");
        let Some(data) = stream(cf, &format!("{base}__substg1.0_37010102"), 256 << 20) else {
            continue;
        };
        if let Some(c) = cid.filter(|c| !c.is_empty()) {
            m.inline
                .insert(c.trim_matches(['<', '>']).to_string(), data.clone());
        }
        m.files.push((name, data));
    }
    Ok(m)
}

fn mail_blocks(b: &mut Build, m: &Mail) {
    b.heading(
        1,
        if m.subject.is_empty() {
            "(no subject)"
        } else {
            &m.subject
        },
    );
    let mut rows: Vec<Vec<String>> = m
        .heads
        .iter()
        .map(|(k, v)| vec![k.clone(), v.clone()])
        .collect();
    if !m.files.is_empty() {
        rows.push(vec![
            "Attached".into(),
            m.files
                .iter()
                .map(|f| f.0.as_str())
                .collect::<Vec<_>>()
                .join(", "),
        ]);
    }
    if !rows.is_empty() {
        b.table(rows, false);
    }
    b.blocks.push(Block::Rule {
        color: "BBBBBB".into(),
        width: 0.5,
    });
    match (&m.html, &m.text) {
        (Some(h), _) => {
            let mut fetch = |src: &str| -> Option<Vec<u8>> {
                src.strip_prefix("cid:")
                    .and_then(|c| m.inline.get(c).cloned())
            };
            html(b, h, &mut fetch);
        }
        (None, Some(t)) => text_to_blocks(b, t),
        (None, None) => b.para("(This email has no text.)"),
    }
}

/// An email file (EML, Outlook MSG, or an MBOX of many) as a PDF, plus every attachment as its own file.
pub(crate) fn mail(name: &str, bytes: &[u8]) -> Result<Out, Error> {
    let mails: Vec<Mail> = if bytes.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]) {
        vec![read_msg(bytes)?]
    } else if bytes.starts_with(b"From ") {
        let parser = mail_parser::MessageParser::new();
        mail_parser::mailbox::mbox::MessageIterator::new(Cursor::new(bytes))
            .filter_map(Result::ok)
            .take(5000)
            .filter_map(|e| parser.parse(e.contents()).map(|m| read_eml(&m)))
            .collect()
    } else {
        let looks = bytes
            .iter()
            .take(4096)
            .position(|&c| c == b':')
            .is_some_and(|i| bytes[..i].iter().all(|c| c.is_ascii_graphic()));
        if !looks {
            return user("This isn't an email file. Pick an .eml, .msg or .mbox file.");
        }
        let m = mail_parser::MessageParser::new()
            .parse(bytes)
            .ok_or_else(|| Error::User("This email can't be read.".into()))?;
        vec![read_eml(&m)]
    };
    if mails.is_empty() {
        return user("This mailbox has no emails in it.");
    }
    let mut b = Build::new();
    for m in &mails {
        b.brk();
        mail_blocks(&mut b, m);
    }
    let title = if mails.len() == 1 {
        file_name(&mails[0].subject, stem(name))
    } else {
        stem(name).to_string()
    };
    let pdf = render(b, &title)?;
    let mut files = vec![(format!("{title}.pdf"), pdf, "application/pdf")];
    let mut seen = std::collections::HashSet::new();
    seen.insert(format!("{title}.pdf"));
    let mut count = 0;
    for m in &mails {
        for (n, data) in &m.files {
            let n = crate::archive::unique_name(&file_name(n, "attachment"), &mut seen);
            let mime = mime_of(&n);
            files.push((n, data.clone(), mime));
            count += 1;
        }
    }
    let first = &mails[0];
    let mut text = String::new();
    if mails.len() > 1 {
        text.push_str(&format!("{} emails in this mailbox.\n\n", mails.len()));
    }
    text.push_str(&format!("Subject: {}\n", first.subject));
    for (k, v) in &first.heads {
        text.push_str(&format!("{k}: {v}\n"));
    }
    text.push_str(&format!(
        "{count} {}.",
        if count == 1 {
            "attachment"
        } else {
            "attachments"
        }
    ));
    Ok(Out {
        files,
        text: Some(text),
    })
}

// ---------- Kindle MOBI to EPUB ----------

/// One chapter of a MOBI book as well-formed XHTML (the tags readers keep, closed in order), and its title.
fn xhtml(chunk: &str, img: &dyn Fn(usize) -> Option<String>) -> (String, String) {
    let mut out = String::new();
    let mut stack: Vec<String> = Vec::new();
    let mut heading: Option<String> = None;
    let mut title = String::new();
    for t in tokens(chunk) {
        match t {
            Tok::Open(n, a, selfc) => {
                let n = local(&n).to_string();
                match n.as_str() {
                    "br" => out.push_str("<br/>"),
                    "hr" => out.push_str("<hr/>"),
                    "img" => {
                        let idx = ["recindex", "hirecindex", "lowrecindex"]
                            .iter()
                            .find_map(|k| attr(&a, k)?.trim().parse::<usize>().ok());
                        if let Some(src) = idx.and_then(img) {
                            out.push_str(&format!("<img src=\"{src}\" alt=\"\"/>"));
                        }
                    }
                    _ if (KEEP.contains(&n.as_str()) || n == "div") && !selfc => {
                        // A new paragraph closes one left open, as HTML does.
                        if n == "p"
                            && let Some(at) = stack.iter().rposition(|x| x == "p")
                        {
                            for x in stack.drain(at..).rev() {
                                out.push_str(&format!("</{x}>"));
                            }
                        }
                        if n.len() == 2
                            && n.starts_with('h')
                            && title.is_empty()
                            && heading.is_none()
                        {
                            heading = Some(String::new());
                        }
                        out.push_str(&format!("<{n}>"));
                        stack.push(n);
                    }
                    _ => {}
                }
            }
            Tok::Close(n) => {
                let n = local(&n);
                if let Some(at) = stack.iter().rposition(|x| x == n) {
                    for x in stack.drain(at..).rev() {
                        if x.len() == 2
                            && x.starts_with('h')
                            && let Some(h) = heading.take()
                        {
                            title = squash_ws(&h).trim().to_string();
                        }
                        out.push_str(&format!("</{x}>"));
                    }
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
    for x in stack.into_iter().rev() {
        out.push_str(&format!("</{x}>"));
    }
    (title, out)
}

fn xml(s: &str) -> String {
    esc_html(s).replace('\'', "&apos;")
}

/// A Kindle MOBI book (without DRM) as an EPUB any reader opens.
pub(crate) fn mobi_epub(name: &str, bytes: &[u8]) -> Result<Out, Error> {
    if bytes.get(60..68) != Some(b"BOOKMOBI") && bytes.get(60..68) != Some(b"TEXtREAd") {
        return user("This isn't a Kindle book. Pick a .mobi, .azw or .prc file.");
    }
    let m = mobi::Mobi::new(bytes.to_vec())
        .map_err(|e| Error::User(format!("This Kindle book can't be read ({e}).")))?;
    if !matches!(m.encryption(), mobi::headers::Encryption::No) {
        return user(
            "This book is locked with DRM, so it can't be converted. Only DRM-free books work.",
        );
    }
    let html = m.content_as_string_lossy();
    if html.trim().is_empty() {
        return user(
            "This book has no text this tool can read. Newer AZW3-only books aren't supported.",
        );
    }
    // Pictures, numbered from 1 as the book's "recindex" counts them.
    let mut pics: Vec<(String, Vec<u8>, &str)> = Vec::new();
    let mut by_index: HashMap<usize, String> = HashMap::new();
    for (k, r) in m.image_records().iter().enumerate() {
        let c = r.content;
        let (ext, mime) = if c.starts_with(&[0xFF, 0xD8]) {
            ("jpg", "image/jpeg")
        } else if c.starts_with(b"\x89PNG") {
            ("png", "image/png")
        } else if c.starts_with(b"GIF8") {
            ("gif", "image/gif")
        } else {
            continue;
        };
        let file = format!("images/img{:04}.{ext}", k + 1);
        by_index.insert(k + 1, file.clone());
        pics.push((file, c.to_vec(), mime));
    }
    let img = |i: usize| by_index.get(&i).cloned();
    let low = html.to_ascii_lowercase();
    let mut cuts = vec![0];
    let mut at = 0;
    while let Some(k) = low[at..].find("<mbp:pagebreak") {
        cuts.push(at + k);
        at += k + 14;
    }
    cuts.push(html.len());
    let mut chapters = Vec::new();
    for w in cuts.windows(2) {
        let (t, body) = xhtml(&html[w[0]..w[1]], &img);
        // Pieces with no words and no pictures (a cover break) are left out.
        let has_words = tokens(&body)
            .iter()
            .any(|t| matches!(t, Tok::Text(s) if !s.trim().is_empty()));
        if has_words || body.contains("<img") {
            chapters.push((t, body));
        }
    }
    if chapters.is_empty() {
        return user("This book has no text this tool can read.");
    }
    let title = {
        let t = m.title();
        if t.trim().is_empty() {
            stem(name).to_string()
        } else {
            t.trim().to_string()
        }
    };
    let author = m.author().unwrap_or_default();
    let id = {
        let mut h: u64 = 0xcbf2_9ce4_8422_2325;
        for &c in bytes.iter().take(1 << 16) {
            h = (h ^ u64::from(c)).wrapping_mul(0x100_0000_01b3);
        }
        format!("urn:toolbench:{h:016x}")
    };
    let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let stored =
        zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
    let deflated = zip::write::SimpleFileOptions::default();
    let zerr = |e: zip::result::ZipError| Error::Engine(e.to_string());
    z.start_file("mimetype", stored).map_err(zerr)?;
    z.write_all(b"application/epub+zip")?;
    z.start_file("META-INF/container.xml", deflated)
        .map_err(zerr)?;
    z.write_all(br#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>"#)?;
    let mut manifest = String::new();
    let mut spine = String::new();
    let mut nav = String::new();
    for (k, (t, body)) in chapters.iter().enumerate() {
        let file = format!("ch{:03}.xhtml", k + 1);
        let label = if t.is_empty() {
            format!("Part {}", k + 1)
        } else {
            t.clone()
        };
        z.start_file(format!("OEBPS/{file}"), deflated)
            .map_err(zerr)?;
        z.write_all(
            format!(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\"><head><title>{}</title></head><body>{body}</body></html>",
                xml(&label)
            )
            .as_bytes(),
        )?;
        manifest.push_str(&format!(
            "<item id=\"c{k}\" href=\"{file}\" media-type=\"application/xhtml+xml\"/>"
        ));
        spine.push_str(&format!("<itemref idref=\"c{k}\"/>"));
        nav.push_str(&format!(
            "<navPoint id=\"n{k}\" playOrder=\"{}\"><navLabel><text>{}</text></navLabel><content src=\"{file}\"/></navPoint>",
            k + 1,
            xml(&label)
        ));
    }
    for (k, (file, data, mime)) in pics.iter().enumerate() {
        z.start_file(format!("OEBPS/{file}"), stored)
            .map_err(zerr)?;
        z.write_all(data)?;
        manifest.push_str(&format!(
            "<item id=\"i{k}\" href=\"{file}\" media-type=\"{mime}\"/>"
        ));
    }
    z.start_file("OEBPS/toc.ncx", deflated).map_err(zerr)?;
    z.write_all(format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<ncx xmlns=\"http://www.daisy.org/z3986/2005/ncx/\" version=\"2005-1\"><head><meta name=\"dtb:uid\" content=\"{id}\"/></head><docTitle><text>{}</text></docTitle><navMap>{nav}</navMap></ncx>",
        xml(&title)
    ).as_bytes())?;
    z.start_file("OEBPS/content.opf", deflated).map_err(zerr)?;
    z.write_all(format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"2.0\" unique-identifier=\"uid\"><metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\"><dc:title>{}</dc:title><dc:creator>{}</dc:creator><dc:language>und</dc:language><dc:identifier id=\"uid\">{id}</dc:identifier></metadata><manifest><item id=\"ncx\" href=\"toc.ncx\" media-type=\"application/x-dtbncx+xml\"/>{manifest}</manifest><spine toc=\"ncx\">{spine}</spine></package>",
        xml(&title),
        xml(&author)
    ).as_bytes())?;
    let epub = z.finish().map_err(zerr)?.into_inner();
    Ok(Out {
        files: vec![(
            format!("{}.epub", file_name(&title, stem(name))),
            epub,
            "application/epub+zip",
        )],
        text: Some(format!(
            "{} {} and {} {}.",
            chapters.len(),
            if chapters.len() == 1 {
                "chapter"
            } else {
                "chapters"
            },
            pics.len(),
            if pics.len() == 1 {
                "picture"
            } else {
                "pictures"
            }
        )),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn whatsapp_chats_from_android_and_iphone_read_as_messages() {
        let android = "12/03/2024, 10:15 - Messages and calls are end-to-end encrypted.\n\
            12/03/2024, 10:15 - Ann: Hi there\n\
            12/03/2024, 10:16 - Bob: Hello\nsecond line\n\
            13/03/2024, 9:05 pm - Ann: IMG-20240313-WA0001.jpg (file attached)\nLook!\n\
            13/03/2024, 9:06 pm - Bob: <Media omitted>";
        let m = chat_messages(android);
        assert_eq!(m.len(), 5);
        assert!(m[0].who.is_none(), "a notice from WhatsApp");
        assert_eq!(m[2].text, "Hello\nsecond line");
        assert_eq!((m[3].hour, m[3].time.as_str()), (21, "9:05 pm"));
        let media = HashMap::from([("IMG-20240313-WA0001.jpg".to_string(), 0usize)]);
        assert_eq!(
            attached(&m[3].text, &media),
            Some(("IMG-20240313-WA0001.jpg", "Look!"))
        );
        let ios = "[12/03/24, 10:15:22\u{202f}PM] Ann: Hi\n\u{200e}[12/03/24, 10:16:01\u{202f}PM] Bob: \u{200e}<attached: 00000012-PHOTO.jpg>";
        let m = chat_messages(ios);
        assert_eq!(m.len(), 2);
        assert_eq!((m[0].who.as_deref(), m[0].hour), (Some("Ann"), 22));
        let media = HashMap::from([("00000012-PHOTO.jpg".to_string(), 0usize)]);
        assert!(attached(&m[1].text, &media).is_some());
        // The whole export becomes a PDF with a summary first.
        let mut b = Build::new();
        let title = chat(&mut b, "WhatsApp Chat with Ann.txt", android.as_bytes()).unwrap();
        assert_eq!(title, "Chat with Ann");
        assert!(render(b, &title).unwrap().starts_with(b"%PDF"));
        let mut b = Build::new();
        assert!(chat(&mut b, "notes.txt", b"just some notes\nno dates here").is_err());
    }

    #[test]
    fn emails_open_with_their_attachments() {
        let eml = b"From: Ann <ann@example.com>\r\nTo: bob@example.com\r\nSubject: Report\r\n\
            Date: Tue, 12 Mar 2024 10:15:00 +0000\r\nMIME-Version: 1.0\r\n\
            Content-Type: multipart/mixed; boundary=\"b\"\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\n\
            Numbers attached.\r\n--b\r\nContent-Type: text/csv; name=\"q1.csv\"\r\n\
            Content-Disposition: attachment; filename=\"q1.csv\"\r\nContent-Transfer-Encoding: base64\r\n\r\n\
            YSxiCjEsMgo=\r\n--b--\r\n";
        let o = mail("report.eml", eml).unwrap();
        assert_eq!(o.files[0].0, "Report.pdf");
        assert!(o.files[0].1.starts_with(b"%PDF"));
        assert_eq!(
            (o.files[1].0.as_str(), o.files[1].1.as_slice()),
            ("q1.csv", &b"a,b\n1,2\n"[..])
        );
        let t = o.text.unwrap();
        assert!(
            t.contains("From: Ann <ann@example.com>") && t.ends_with("1 attachment."),
            "{t}"
        );
        let mbox = b"From ann@example.com Sat Jan  3 01:05:34 1996\nFrom: Ann <ann@example.com>\nSubject: One\n\nHi.\n\n\
            From bob@example.com Sun Jan  4 10:00:00 1996\nFrom: Bob <bob@example.com>\nSubject: Two\n\nHello.\n";
        let o = mail("inbox.mbox", mbox).unwrap();
        assert!(o.text.unwrap().starts_with("2 emails"));
        assert!(mail("x.eml", b"\x00\x01binary").is_err());
        assert!(mail("x.msg", b"\xD0\xCF\x11\xE0garbage").is_err());
    }

    #[test]
    fn mobi_html_becomes_well_formed_chapters() {
        let (t, x) = xhtml(
            "<h2>One</h2><p>A<br>B<p>C</b><img recindex=\"00002\"><font>D</font>",
            &|i| (i == 2).then(|| "images/img0002.jpg".to_string()),
        );
        assert_eq!(t, "One");
        assert_eq!(
            x,
            "<h2>One</h2><p>A<br/>B</p><p>C<img src=\"images/img0002.jpg\" alt=\"\"/>D</p>"
        );
        assert!(mobi_epub("x.mobi", b"not a book").is_err());
        let mut fake = vec![0u8; 100];
        fake[60..68].copy_from_slice(b"BOOKMOBI");
        assert!(
            mobi_epub("x.mobi", &fake).is_err(),
            "a damaged book is refused, not a crash"
        );
    }
}
