//! Golden PDF fixtures (fixtures/pdf, made by tools/make-pdf-fixtures.py). Every output re-opens in PDFium and in
//! lopdf with the page count the op should give; ops that shouldn't touch the text keep it page for page.
use engine::Error;
use engine::pdf::{Op, combine, each, render, texts};
use std::path::PathBuf;
use std::time::Instant;

const GOOD: [&str; 13] = [
    "one-page.pdf",
    "500-pages.pdf",
    "scanned.pdf",
    "restricted.pdf",
    "forms.pdf",
    "annotations.pdf",
    "bookmarks.pdf",
    "pdfa.pdf",
    "broken-xref.pdf",
    "linearized.pdf",
    "mixed-sizes.pdf",
    "cjk.pdf",
    "rtl.pdf",
];

fn read(name: &str) -> Vec<u8> {
    std::fs::read(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../fixtures/pdf")
            .join(name),
    )
    .unwrap_or_else(|e| panic!("{name}: {e}"))
}

fn op(v: serde_json::Value) -> Op {
    serde_json::from_value(v).unwrap()
}

/// Opens in both readers; returns PDFium's text per page.
fn reopen(b: &[u8], pages: usize, what: &str) -> Vec<String> {
    let d = lopdf::Document::load_mem(b).unwrap_or_else(|e| panic!("{what}: lopdf: {e}"));
    assert_eq!(d.get_pages().len(), pages, "{what}: lopdf pages");
    let t = texts(b, "").unwrap_or_else(|e| panic!("{what}: PDFium: {e}"));
    assert_eq!(t.len(), pages, "{what}: PDFium pages");
    t
}

fn one(o: &Op, name: &str, b: &[u8]) -> Vec<u8> {
    let mut out = each(o, name, b).unwrap_or_else(|e| panic!("{name} {o:?}: {e}"));
    assert_eq!(out.files.len(), 1, "{name} {o:?}");
    out.files.remove(0).1
}

#[test]
fn every_fixture_survives_every_op() {
    for name in GOOD {
        let b = read(name);
        let before = reopen(&b, texts(&b, "").unwrap().len(), name);
        let n = before.len();
        let w = |s: &str| format!("{name} {s}");
        // Ops that keep every page and its text.
        for (label, o) in [
            (
                "rotate",
                op(serde_json::json!({"op": "rotate", "pages": "all", "angle": 90})),
            ),
            (
                "margins",
                op(
                    serde_json::json!({"op": "margins", "pages": "all", "top": 10, "right": 10, "bottom": 10, "left": 10}),
                ),
            ),
            (
                "meta",
                op(serde_json::json!({"op": "meta", "title": "Golden", "author": "Test"})),
            ),
            ("strip", op(serde_json::json!({"op": "strip"}))),
            (
                "reverse twice",
                op(serde_json::json!({"op": "pages", "pages": "reverse"})),
            ),
        ] {
            let mut out = one(&o, name, &b);
            if label == "reverse twice" {
                out = one(&o, name, &out);
            }
            let after = reopen(&out, n, &w(label));
            if label == "rotate" {
                // A turned page reads its lines in the new up-down order; the lines themselves are the same.
                let sorted = |v: &[String]| {
                    v.iter()
                        .map(|t| {
                            let mut l: Vec<&str> = t.lines().collect();
                            l.sort();
                            l.join("\n")
                        })
                        .collect::<Vec<_>>()
                };
                assert_eq!(sorted(&after), sorted(&before), "{}", w(label));
            } else {
                assert_eq!(after, before, "{}", w(label));
            }
        }
        // Ops that change the pages.
        assert_eq!(
            reopen(
                &one(
                    &op(serde_json::json!({"op": "pages", "pages": "1"})),
                    name,
                    &b
                ),
                1,
                &w("first page")
            )[0],
            before[0]
        );
        if n > 1 {
            let t = reopen(
                &one(
                    &op(serde_json::json!({"op": "delete", "pages": "1"})),
                    name,
                    &b,
                ),
                n - 1,
                &w("delete"),
            );
            assert_eq!(t, before[1..], "{name} delete");
        }
        reopen(
            &one(
                &op(serde_json::json!({"op": "nup", "per": 4, "size": "a4"})),
                name,
                &b,
            ),
            n.div_ceil(4),
            &w("4-up"),
        );
        reopen(
            &one(
                &op(serde_json::json!({"op": "booklet", "size": "a4"})),
                name,
                &b,
            ),
            n.div_ceil(4) * 2,
            &w("booklet"),
        );
        reopen(
            &one(
                &op(
                    serde_json::json!({"op": "crop", "pages": "all", "top": 5, "right": 5, "bottom": 5, "left": 5}),
                ),
                name,
                &b,
            ),
            n,
            &w("crop"),
        );
        reopen(
            &one(
                &op(serde_json::json!({"op": "resize", "size": "letter", "orient": "auto"})),
                name,
                &b,
            ),
            n,
            &w("resize"),
        );
        reopen(
            &one(
                &op(serde_json::json!({"op": "duplicate", "pages": "1", "times": 1})),
                name,
                &b,
            ),
            n + 1,
            &w("duplicate"),
        );
        let every = n.div_ceil(3).max(1);
        let parts = each(
            &op(serde_json::json!({"op": "split", "mode": "every", "every": every})),
            name,
            &b,
        )
        .unwrap();
        assert_eq!(parts.files.len(), n.div_ceil(every), "{name} split");
        let mut joined_text = Vec::new();
        for (f, pb, _) in &parts.files {
            let pages = lopdf::Document::load_mem(pb).unwrap().get_pages().len();
            joined_text.extend(reopen(pb, pages, &w(f)));
        }
        assert_eq!(
            joined_text, before,
            "{name}: split parts hold every page's text, in order"
        );
        let merged = combine(
            &op(serde_json::json!({"op": "merge", "name": "m", "bookmarks": true})),
            vec![
                (name.into(), b.clone()),
                ("one-page.pdf".into(), read("one-page.pdf")),
            ],
            |_| {},
        )
        .unwrap();
        let t = reopen(&merged.files[0].1, n + 1, &w("merge"));
        assert_eq!(t[..n], before[..], "{name} merge");
        // Locked with a password, then opened again: the same text.
        let locked = one(
            &op(serde_json::json!({"op": "protect", "user": "pw", "allow": ["print"]})),
            name,
            &b,
        );
        assert!(
            matches!(texts(&locked, ""), Err(Error::User(_))),
            "{name}: locked"
        );
        let open = one(
            &op(serde_json::json!({"op": "unlock", "password": "pw"})),
            name,
            &locked,
        );
        assert_eq!(reopen(&open, n, &w("unlock")), before);
        for r in [
            "count",
            "sizes",
            "version",
            "structure",
            "sizeReport",
            "fonts",
            "colors",
        ] {
            let t = each(&op(serde_json::json!({"op": r})), name, &b)
                .unwrap_or_else(|e| panic!("{name} {r}: {e}"))
                .text
                .unwrap();
            assert!(!t.trim().is_empty(), "{name} {r}");
        }
    }
}

#[test]
fn locked_files_need_their_password() {
    for name in ["encrypted-rc4.pdf", "encrypted-aes256.pdf"] {
        let b = read(name);
        assert!(
            matches!(each(&Op::Count, name, &b), Err(Error::User(m)) if m.contains("locked")),
            "{name}"
        );
        assert!(
            matches!(texts(&b, ""), Err(Error::User(m)) if m.contains("locked")),
            "{name}"
        );
        assert!(
            matches!(each(&op(serde_json::json!({"op": "unlock", "password": "wrong"})), name, &b), Err(Error::User(m)) if m.contains("isn't right")),
            "{name}"
        );
        for pw in ["user", "owner"] {
            let open = one(
                &op(serde_json::json!({"op": "unlock", "password": pw})),
                name,
                &b,
            );
            assert!(reopen(&open, 1, name)[0].contains("Page 1"), "{name} {pw}");
        }
    }
    // Limits only: unlocking needs no password and lifts them.
    let open = one(
        &op(serde_json::json!({"op": "unlock", "password": ""})),
        "restricted.pdf",
        &read("restricted.pdf"),
    );
    assert!(!lopdf::Document::load_mem(&open).unwrap().was_encrypted());
    assert!(
        matches!(each(&op(serde_json::json!({"op": "unlock", "password": ""})), "one-page.pdf", &read("one-page.pdf")), Err(Error::User(m)) if m.contains("isn't locked"))
    );
}

#[test]
fn not_pdfs_fail_cleanly() {
    for name in ["empty.pdf", "fake.pdf"] {
        let b = read(name);
        for o in [
            Op::Count,
            Op::Strip,
            op(serde_json::json!({"op": "pages", "pages": "1"})),
        ] {
            assert!(
                matches!(each(&o, name, &b), Err(Error::User(_))),
                "{name} {o:?}"
            );
        }
        assert!(matches!(texts(&b, ""), Err(Error::User(_))), "{name}");
        assert!(
            matches!(combine(&op(serde_json::json!({"op": "merge", "name": "m"})), vec![(name.into(), b.clone()), ("one-page.pdf".into(), read("one-page.pdf"))], |_| {}), Err(Error::User(m)) if m.starts_with(name)),
            "{name}"
        );
    }
}

#[test]
fn forms_bookmarks_and_attachments_carry_over() {
    // A page split off a form is still a form.
    let parts = each(
        &op(serde_json::json!({"op": "split", "mode": "every", "every": 1})),
        "forms.pdf",
        &read("forms.pdf"),
    )
    .unwrap();
    let d = lopdf::Document::load_mem(&parts.files[0].1).unwrap();
    let form = d
        .catalog()
        .unwrap()
        .get_deref(b"AcroForm", &d)
        .unwrap()
        .as_dict()
        .unwrap();
    assert_eq!(
        form.get_deref(b"Fields", &d)
            .unwrap()
            .as_array()
            .unwrap()
            .len(),
        3
    );
    // One file per top bookmark.
    let parts = each(
        &op(serde_json::json!({"op": "split", "mode": "bookmarks"})),
        "bookmarks.pdf",
        &read("bookmarks.pdf"),
    )
    .unwrap();
    let names: Vec<&str> = parts.files.iter().map(|f| f.0.as_str()).collect();
    assert_eq!(
        names,
        [
            "bookmarks-1-Introduction.pdf",
            "bookmarks-2-Methods.pdf",
            "bookmarks-3-Results.pdf"
        ]
    );
    // Mixed sizes are told apart; the turned page reads sideways.
    let t = each(&Op::Sizes, "mixed-sizes.pdf", &read("mixed-sizes.pdf"))
        .unwrap()
        .text
        .unwrap();
    assert!(
        t.contains("Page 1: A4 portrait")
            && t.contains("Page 2: A4 landscape")
            && t.contains("Page 3: Letter portrait")
            && t.contains("Page 4: A4 landscape"),
        "{t}"
    );
    let t = each(&Op::Version, "pdfa.pdf", &read("pdfa.pdf"))
        .unwrap()
        .text
        .unwrap();
    assert!(t.contains("PDF/A-2b"), "{t}");
    let t = each(&Op::Fonts, "scanned.pdf", &read("scanned.pdf"))
        .unwrap()
        .text
        .unwrap();
    assert!(t.starts_with("No fonts"), "{t}");
    assert!(matches!(
        each(&Op::Attachments, "one-page.pdf", &read("one-page.pdf")),
        Err(Error::User(_))
    ));
}

#[test]
fn big_files_stay_quick() {
    // The first page of 500 opens and draws in well under a second.
    let b = read("500-pages.pdf");
    let t = Instant::now();
    let img = render(&b, "", 0, 1080).unwrap();
    assert!(
        img.width() == 1080 && t.elapsed().as_millis() < 1000,
        "{:?}",
        t.elapsed()
    );
    // 20 files of 100 pages merge into 2,000.
    let hundred = each(
        &op(serde_json::json!({"op": "pages", "pages": "1-100"})),
        "500-pages.pdf",
        &b,
    )
    .unwrap()
    .files
    .remove(0)
    .1;
    let files: Vec<(String, Vec<u8>)> = (0..20)
        .map(|i| (format!("part{i}.pdf"), hundred.clone()))
        .collect();
    let t = Instant::now();
    let m = combine(
        &op(serde_json::json!({"op": "merge", "name": "all"})),
        files,
        |_| {},
    )
    .unwrap();
    let d = lopdf::Document::load_mem(&m.files[0].1).unwrap();
    assert_eq!(d.get_pages().len(), 2000);
    assert!(t.elapsed().as_secs() < 20, "{:?}", t.elapsed());
}

fn run(v: serde_json::Value, name: &str, b: &[u8]) -> Result<engine::pdf::Out, Error> {
    each(&op(v), name, b)
}

#[test]
fn exports_read_every_fixture() {
    for name in GOOD {
        let b = read(name);
        let before = texts(&b, "").unwrap();
        let n = before.len();
        let has_text = before.iter().any(|t| !t.trim().is_empty());
        let w = |s: &str| format!("{name} {s}");
        // Page 1 as a picture, in each format.
        for f in ["png", "jpg", "webp"] {
            let out = run(
                serde_json::json!({"op": "render", "pages": "1", "format": f, "dpi": 72}),
                name,
                &b,
            )
            .unwrap_or_else(|e| panic!("{}: {e}", w(f)));
            assert_eq!(out.files.len(), 1, "{}", w(f));
            assert!(out.files[0].0.ends_with(&format!(".{f}")), "{}", w(f));
            let img = image::load_from_memory(&out.files[0].1).unwrap();
            assert!(img.width() > 100 && img.height() > 100, "{}", w(f));
        }
        // Text, words, Markdown and HTML: text PDFs give it back; scans say they have none.
        for o in ["text", "markdown", "html"] {
            match run(serde_json::json!({"op": o}), name, &b) {
                Ok(out) => {
                    assert!(has_text, "{}", w(o));
                    let s = String::from_utf8(out.files[0].1.clone()).unwrap();
                    let first = before.iter().find(|t| !t.trim().is_empty()).unwrap();
                    let word = first
                        .split_whitespace()
                        .find(|x| x.chars().count() > 3)
                        .unwrap_or("");
                    let word = word.trim_matches(|c: char| !c.is_alphanumeric());
                    assert!(s.contains(word), "{}: {word:?} not in {s:.300}", w(o));
                }
                Err(Error::User(m)) => assert!(!has_text && m.contains("no text"), "{}: {m}", w(o)),
                Err(e) => panic!("{}: {e}", w(o)),
            }
        }
        let t = run(serde_json::json!({"op": "words"}), name, &b)
            .unwrap()
            .text
            .unwrap();
        assert!(
            t.starts_with("Words: ") && t.contains(&format!("Pages: {n}")),
            "{}: {t}",
            w("words")
        );
        run(
            serde_json::json!({"op": "search", "query": "page"}),
            name,
            &b,
        )
        .unwrap();
        run(
            serde_json::json!({"op": "links", "written": true}),
            name,
            &b,
        )
        .unwrap();
        // Dark pages and repair keep every page and its text.
        let dark = one(&op(serde_json::json!({"op": "invert"})), name, &b);
        assert_eq!(reopen(&dark, n, &w("invert")), before);
        let fixed = each(&op(serde_json::json!({"op": "repair"})), name, &b).unwrap();
        assert_eq!(reopen(&fixed.files[0].1, n, &w("repair")), before);
        // The contact sheet holds every page, 20 a sheet.
        let sheet = one(
            &op(serde_json::json!({"op": "sheet", "cols": 4, "labels": true, "pdf": true})),
            name,
            &b,
        );
        reopen(&sheet, n.div_ceil(20), &w("sheet"));
    }
}

#[test]
fn exports_find_what_is_in_the_pages() {
    let notes = read("annotations.pdf");
    let h = run(
        serde_json::json!({"op": "highlights"}),
        "annotations.pdf",
        &notes,
    )
    .unwrap()
    .text
    .unwrap();
    assert!(
        h.contains("> quick brown fox") && h.contains("Check this") && h.contains("## Page 1"),
        "{h}"
    );
    let l = run(
        serde_json::json!({"op": "links", "written": true}),
        "annotations.pdf",
        &notes,
    )
    .unwrap()
    .text
    .unwrap();
    assert!(
        l.starts_with("1 link (1 to the web") && l.contains("p.1  https://example.com/"),
        "{l}"
    );
    // Marks go, the link stays.
    let out = run(
        serde_json::json!({"op": "unannotate", "links": true, "forms": true}),
        "annotations.pdf",
        &notes,
    )
    .unwrap();
    assert!(
        out.text.as_deref().unwrap().contains("1 highlights")
            && out.text.as_deref().unwrap().contains("1 notes"),
        "{:?}",
        out.text
    );
    let l = run(serde_json::json!({"op": "links"}), "a.pdf", &out.files[0].1)
        .unwrap()
        .text
        .unwrap();
    assert!(l.starts_with("1 link"), "{l}");
    assert!(matches!(
        run(
            serde_json::json!({"op": "highlights"}),
            "a.pdf",
            &out.files[0].1
        ),
        Err(Error::User(_))
    ));
    // A flattened form keeps what was filled in, as part of the page.
    let form = read("forms.pdf");
    let flat = one(
        &op(serde_json::json!({"op": "flatten"})),
        "forms.pdf",
        &form,
    );
    let d = lopdf::Document::load_mem(&flat).unwrap();
    assert!(d.catalog().unwrap().get(b"AcroForm").is_err());
    assert!(
        reopen(&flat, 1, "flatten")[0].contains("Asha Rao"),
        "{:?}",
        texts(&flat, "")
    );
    assert!(matches!(
        run(
            serde_json::json!({"op": "flatten"}),
            "one-page.pdf",
            &read("one-page.pdf")
        ),
        Err(Error::User(_))
    ));
    // Repair says what it fixed.
    let t = run(
        serde_json::json!({"op": "repair"}),
        "broken-xref.pdf",
        &read("broken-xref.pdf"),
    )
    .unwrap()
    .text
    .unwrap();
    assert!(t.contains("cross-reference"), "{t}");
    let t = run(
        serde_json::json!({"op": "repair"}),
        "one-page.pdf",
        &read("one-page.pdf"),
    )
    .unwrap()
    .text
    .unwrap();
    assert!(t.starts_with("Nothing looked broken"), "{t}");
    // The scan's photo comes out as the JPEG it is.
    let imgs = run(
        serde_json::json!({"op": "images"}),
        "scanned.pdf",
        &read("scanned.pdf"),
    )
    .unwrap();
    assert!(
        imgs.files
            .iter()
            .any(|f| f.0.ends_with(".jpg") && f.1.starts_with(&[0xFF, 0xD8])),
        "{:?}",
        imgs.files.iter().map(|f| &f.0).collect::<Vec<_>>()
    );
    assert!(matches!(
        run(
            serde_json::json!({"op": "images"}),
            "one-page.pdf",
            &read("one-page.pdf")
        ),
        Err(Error::User(_))
    ));
    // Dark mode: the white page turns black.
    let dark = one(
        &op(serde_json::json!({"op": "invert"})),
        "one-page.pdf",
        &read("one-page.pdf"),
    );
    let img = render(&dark, "", 0, 200).unwrap();
    assert!(img.get_pixel(3, 3)[0] < 40, "{:?}", img.get_pixel(3, 3));
    // A screenshot trims to the ink.
    let shot = run(
        serde_json::json!({"op": "shot", "page": 1, "scale": 1, "trim": true}),
        "one-page.pdf",
        &read("one-page.pdf"),
    )
    .unwrap();
    let full = run(
        serde_json::json!({"op": "shot", "page": 1, "scale": 1}),
        "one-page.pdf",
        &read("one-page.pdf"),
    )
    .unwrap();
    let (a, z) = (
        image::load_from_memory(&shot.files[0].1).unwrap(),
        image::load_from_memory(&full.files[0].1).unwrap(),
    );
    assert!(a.width() < z.width() && a.height() < z.height());
    // Contact sheet pictures: 500 pages at 20 a sheet.
    let s = run(
        serde_json::json!({"op": "sheet", "cols": 4, "labels": true}),
        "500-pages.pdf",
        &read("500-pages.pdf"),
    )
    .unwrap();
    assert_eq!(s.files.len(), 25);
    assert!(s.files[0].0 == "500-pages-sheet-01.jpg", "{}", s.files[0].0);
}

fn zip_names(b: &[u8]) -> Vec<String> {
    let z = zip::ZipArchive::new(std::io::Cursor::new(b)).unwrap();
    z.file_names().map(|n| n.unwrap().to_string()).collect()
}

fn zip_text(b: &[u8], name: &str) -> String {
    use std::io::Read;
    let mut z = zip::ZipArchive::new(std::io::Cursor::new(b)).unwrap();
    let mut s = String::new();
    z.by_name(name).unwrap().read_to_string(&mut s).unwrap();
    s
}

#[test]
fn conversions_keep_pages_and_text() {
    for name in GOOD {
        let b = read(name);
        let before = texts(&b, "").unwrap();
        let n = before.len();
        let gray = one(&op(serde_json::json!({"op": "grayscale"})), name, &b);
        assert_eq!(reopen(&gray, n, &format!("{name} grayscale")), before);
        match each(
            &op(serde_json::json!({"op": "compress", "level": "strong"})),
            name,
            &b,
        ) {
            Ok(out) => {
                assert!(out.files[0].1.len() < b.len(), "{name} compress");
                assert_eq!(
                    reopen(&out.files[0].1, n, &format!("{name} compress")),
                    before
                );
            }
            Err(Error::User(m)) => assert!(m.contains("already"), "{name}: {m}"),
            Err(e) => panic!("{name} compress: {e}"),
        }
    }
    // Gray means gray: the blue link text and the scan's photo.
    for name in ["annotations.pdf", "scanned.pdf"] {
        let gray = one(
            &op(serde_json::json!({"op": "grayscale"})),
            name,
            &read(name),
        );
        let img = render(&gray, "", 0, 300).unwrap();
        let worst = img
            .pixels()
            .map(|p| {
                (p[0] as i32 - p[1] as i32)
                    .abs()
                    .max((p[1] as i32 - p[2] as i32).abs())
            })
            .max()
            .unwrap();
        assert!(worst <= 6, "{name}: colour left, {worst}");
    }
    // 500 pages pack smaller with object streams.
    let big = read("500-pages.pdf");
    let small = each(
        &op(serde_json::json!({"op": "compress", "level": "balanced"})),
        "500-pages.pdf",
        &big,
    )
    .unwrap();
    assert!(
        small.files[0].1.len() < big.len() * 9 / 10,
        "{} vs {}",
        small.files[0].1.len(),
        big.len()
    );
}

#[test]
fn office_files_hold_the_content() {
    // A table drawn with our own writer.
    let row = |a: &str, b: &str| serde_json::json!({"type": "row", "cols": [1, 1], "cells": [[{"type": "text", "text": a}], [{"type": "text", "text": b}]]});
    let doc: engine::doc::Doc = serde_json::from_value(serde_json::json!({"blocks": [
        {"type": "text", "text": "Sales by region", "size": 22},
        row("Region", "Sales"), row("North", "1,200"), row("South", "980"),
    ]}))
    .unwrap();
    let pdf = engine::doc::render(&doc).unwrap();
    let csv = each(&op(serde_json::json!({"op": "tables"})), "sales.pdf", &pdf).unwrap();
    assert_eq!(csv.files.len(), 1);
    assert_eq!(
        String::from_utf8(csv.files[0].1.clone()).unwrap(),
        "Region,Sales\r\nNorth,\"1,200\"\r\nSouth,980\r\n"
    );
    let x = each(
        &op(serde_json::json!({"op": "tables", "excel": true})),
        "sales.pdf",
        &pdf,
    )
    .unwrap();
    let sheet = zip_text(&x.files[0].1, "xl/worksheets/sheet1.xml");
    assert!(
        sheet.contains("<v>1200</v>") && sheet.contains(">Region</t>"),
        "{sheet}"
    );
    assert!(matches!(
        each(
            &op(serde_json::json!({"op": "tables"})),
            "one-page.pdf",
            &read("one-page.pdf")
        ),
        Err(Error::User(_))
    ));
    // Word: headings and text, and the pictures.
    let w = each(
        &op(serde_json::json!({"op": "word", "pictures": true})),
        "sales.pdf",
        &pdf,
    )
    .unwrap();
    let body = zip_text(&w.files[0].1, "word/document.xml");
    assert!(
        body.contains("Heading1") && body.contains(">Sales by region<") && body.contains("<w:tbl>"),
        "{body:.600}"
    );
    assert!(
        body.contains("<w:gridCol w:w=\"") && body.contains("<w:tblHeader/>"),
        "columns have widths and the header repeats: {body:.900}"
    );
    // A picture between two paragraphs stays between them, at its size on the page (40 mm).
    let mut png = Vec::new();
    image::RgbImage::from_pixel(64, 32, image::Rgb([200, 60, 40]))
        .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
        .unwrap();
    let doc: engine::doc::Doc = serde_json::from_value(serde_json::json!({"blocks": [
        {"type": "text", "text": "Words above the picture."},
        {"type": "image", "data": base64_of(&png), "widthMm": 40},
        {"type": "text", "text": "Words below the picture."},
    ]}))
    .unwrap();
    let w = each(
        &op(serde_json::json!({"op": "word", "pictures": true})),
        "photo.pdf",
        &engine::doc::render(&doc).unwrap(),
    )
    .unwrap();
    let body = zip_text(&w.files[0].1, "word/document.xml");
    let (above, pic, below) = (
        body.find("Words above").unwrap(),
        body.find("<w:drawing>").expect("a picture"),
        body.find("Words below").unwrap(),
    );
    assert!(above < pic && pic < below, "{body:.1500}");
    // 40 mm is 1,440,000 EMU; allow for rounding.
    let cx: u64 = body
        .split("<wp:extent cx=\"")
        .nth(1)
        .unwrap()
        .split('"')
        .next()
        .unwrap()
        .parse()
        .unwrap();
    assert!((1_400_000..1_480_000).contains(&cx), "{cx}");
    let w = each(
        &op(serde_json::json!({"op": "word", "pictures": true})),
        "bookmarks.pdf",
        &read("bookmarks.pdf"),
    )
    .unwrap();
    let body = zip_text(&w.files[0].1, "word/document.xml");
    assert_eq!(body.matches("w:type=\"page\"").count(), 5);
    // PowerPoint: a slide and a picture per page.
    let p = each(
        &op(serde_json::json!({"op": "slides"})),
        "mixed-sizes.pdf",
        &read("mixed-sizes.pdf"),
    )
    .unwrap();
    let names = zip_names(&p.files[0].1);
    for k in 1..=4 {
        assert!(
            names.contains(&format!("ppt/slides/slide{k}.xml"))
                && names.contains(&format!("ppt/media/page{k}.jpg")),
            "{names:?}"
        );
    }
    assert!(zip_text(&p.files[0].1, "ppt/presentation.xml").contains("r:id=\"rId6\""));
}

#[test]
fn marks_land_on_every_page() {
    let mark = |text: &str, at: &str| serde_json::json!({"text": text, "at": at, "size": 10});
    for name in GOOD {
        let b = read(name);
        let before = texts(&b, "").unwrap();
        let n = before.len();
        // Page numbers and a footer, read back on each page as seen (turned pages included).
        let out = one(
            &op(
                serde_json::json!({"op": "stamp", "marks": [mark("Page {page} of {pages}", "bc"), mark("{file}", "tl")]}),
            ),
            name,
            &b,
        );
        let after = reopen(&out, n, &format!("{name} stamp"));
        for (k, t) in after.iter().enumerate().take(5) {
            assert!(
                t.contains(&format!("Page {} of {n}", k + 1)),
                "{name} p{}: {t:.200}",
                k + 1
            );
            assert!(t.contains(name.trim_end_matches(".pdf")), "{name}");
        }
        // A watermark tagged as one comes off again, leaving the page's own text.
        let wm = one(
            &op(
                serde_json::json!({"op": "stamp", "pages": "1", "marks": [{"text": "CONFIDENTIAL", "size": 60, "angle": 45, "opacity": 0.2, "role": "watermark"}]}),
            ),
            name,
            &b,
        );
        assert!(
            texts(&wm, "").unwrap()[0].contains("CONFIDENTIAL"),
            "{name}"
        );
        let clean = one(&op(serde_json::json!({"op": "unwatermark"})), name, &wm);
        assert_eq!(reopen(&clean, n, &format!("{name} unwatermark")), before);
        // Bookmarks written and read back.
        let bm = one(
            &op(serde_json::json!({"op": "bookmarks", "outline": "Start | 1\n  Inside | 1"})),
            name,
            &b,
        );
        let t = each(&op(serde_json::json!({"op": "bookmarks"})), name, &bm)
            .unwrap()
            .text
            .unwrap();
        assert!(t.starts_with("Start | 1\n  Inside | 1"), "{name}: {t}");
    }
}

#[test]
fn marks_across_files_and_secure_redaction() {
    // Bates numbers run on from file to file.
    let files = vec![
        ("a.pdf".to_string(), read("bookmarks.pdf")),
        ("b.pdf".to_string(), read("one-page.pdf")),
    ];
    let out = combine(&op(serde_json::json!({"op": "bates", "prefix": "ABC", "start": 1, "digits": 6, "at": "br", "size": 9})), files, |_| {}).unwrap();
    assert_eq!(out.files.len(), 2);
    assert!(texts(&out.files[0].1, "").unwrap()[5].contains("ABC000006"));
    assert!(texts(&out.files[1].1, "").unwrap()[0].contains("ABC000007"));
    assert_eq!(
        out.text.unwrap(),
        "a.pdf: ABC000001 – ABC000006\nb.pdf: ABC000007 – ABC000007"
    );
    // A letterhead under every page: its text joins each page's.
    let head = engine::doc::render(
        &serde_json::from_value(
            serde_json::json!({"blocks": [{"type": "text", "text": "Acme Letterhead"}]}),
        )
        .unwrap(),
    )
    .unwrap();
    let out = combine(
        &op(serde_json::json!({"op": "overlay", "under": true})),
        vec![
            ("doc.pdf".into(), read("mixed-sizes.pdf")),
            ("head.pdf".into(), head),
        ],
        |_| {},
    )
    .unwrap();
    let t = reopen(&out.files[0].1, 4, "overlay");
    assert!(t.iter().all(|p| p.contains("Acme Letterhead")), "{t:?}");
    // Compare: one changed page is found.
    let five = read("bookmarks.pdf");
    let changed = each(&op(serde_json::json!({"op": "stamp", "pages": "3", "marks": [{"text": "Added line", "at": "tc"}]})), "x.pdf", &five).unwrap().files.remove(0).1;
    let t = combine(
        &op(serde_json::json!({"op": "compare"})),
        vec![
            ("old.pdf".into(), five.clone()),
            ("new.pdf".into(), changed),
        ],
        |_| {},
    )
    .unwrap()
    .text
    .unwrap();
    assert!(
        t.contains("Page 3\n+ Added line") && t.contains("Text differs on 1 page."),
        "{t}"
    );
    let t = combine(
        &op(serde_json::json!({"op": "compare"})),
        vec![("a.pdf".into(), five.clone()), ("b.pdf".into(), five)],
        |_| {},
    )
    .unwrap()
    .text
    .unwrap();
    assert!(t.contains("The text is the same on every page."), "{t}");
    // Redaction: the word is gone from the text layer, the rest of the document stays text.
    let b = read("bookmarks.pdf");
    let before = texts(&b, "").unwrap();
    let word = before[1]
        .split_whitespace()
        .find(|w| w.len() > 4)
        .unwrap()
        .to_string();
    let out = each(
        &op(serde_json::json!({"op": "redact", "terms": word, "clean": true})),
        "bookmarks.pdf",
        &b,
    )
    .unwrap();
    let after = reopen(&out.files[0].1, 6, "redact");
    assert!(
        after.iter().all(|t| !t.contains(&word)),
        "{word} still in {after:?}"
    );
    assert!(out.text.unwrap().starts_with("Blacked out"));
    assert!(matches!(
        each(
            &op(serde_json::json!({"op": "redact", "terms": "zzzqqq"})),
            "one-page.pdf",
            &read("one-page.pdf")
        ),
        Err(Error::User(_))
    ));
}

#[test]
fn documents_become_pdfs() {
    let doc = |name: &str| {
        std::fs::read(
            PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("../../fixtures/docs")
                .join(name),
        )
        .unwrap()
    };
    let to = serde_json::json!({"op": "toPdf"});
    // Each file, its page count and text that must come across (all pages joined).
    for (name, pages, want) in [
        (
            "report.docx",
            2,
            &[
                "Quarterly Report",
                "Summary",
                "Sales grew in every region",
                "First point",
                "1.",
                "Step two",
                "North",
                "1,200",
                "Details",
                "Café prices rose 3%",
                "Kraków",
            ][..],
        ),
        (
            "slides.pptx",
            4,
            &[
                "Launch Plan",
                "December 2026",
                "Goals",
                "Ship the app",
                "Android first",
                "Numbers",
                "767",
            ],
        ),
        (
            "sales.xlsx",
            2,
            &[
                "Sales",
                "Region",
                "North",
                "1200.5",
                "2026-12-01",
                "TRUE",
                "Notes",
                "Checked by finance",
            ],
        ),
        (
            "book.epub",
            2,
            &[
                "Chapter One",
                "It was a quiet morning.",
                "Chapter Two",
                "The end came soon after.",
            ],
        ),
        (
            "page.html",
            1,
            &[
                "Price List",
                "All prices include tax.",
                "Tea",
                "Coffee",
                "Item",
                "2.50",
            ],
        ),
        (
            "notes.md",
            1,
            &[
                "Meeting Notes",
                "We agreed on three things:",
                "3.",
                "Rest",
                "Asha",
                "npm run build",
            ],
        ),
        (
            "letter.txt",
            1,
            &["Dear Sam,", "Thank you for the café visit.", "Asha"],
        ),
    ] {
        let out = each(&op(to.clone()), name, &doc(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
        let t = reopen(&out.files[0].1, pages, name).join("\n");
        for w in want {
            assert!(t.contains(w), "{name}: no {w:?} in {t}");
        }
        assert!(
            !t.contains("alert(")
                && !t.contains("Not in reading order")
                && !t.contains("Hidden")
                && !t.contains("color:red"),
            "{name}: {t}"
        );
        assert_eq!(
            out.files[0].0,
            format!("{}.pdf", name.rsplit_once('.').unwrap().0)
        );
    }
    // Pictures come across: the Word file's photo and the EPUB's are drawn on the page.
    for name in ["report.docx", "book.epub", "slides.pptx"] {
        let pdf = one(&op(to.clone()), name, &doc(name));
        let d = lopdf::Document::load_mem(&pdf).unwrap();
        let images = d
            .objects
            .values()
            .filter(|o| {
                o.as_stream().is_ok_and(|s| {
                    s.dict.get(b"Subtype").and_then(|v| v.as_name()).ok() == Some(b"Image")
                })
            })
            .count();
        assert!(images >= 1, "{name}: no picture");
    }
    // Slides keep their shape: pages are 16:9 or 4:3 landscape.
    let pdf = one(&op(to.clone()), "slides.pptx", &doc("slides.pptx"));
    let d = lopdf::Document::load_mem(&pdf).unwrap();
    let mb = d
        .get_dictionary(*d.get_pages().get(&1).unwrap())
        .unwrap()
        .get(b"MediaBox")
        .unwrap()
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_float().unwrap())
        .collect::<Vec<_>>();
    assert!(mb[2] > mb[3], "{mb:?}");
    // Not a document, an empty file, a damaged Word file.
    for (name, b) in [
        ("photo.docx", b"not a zip".to_vec()),
        ("empty.txt", vec![]),
        ("bin.txt", vec![0, 1, 2, 0]),
    ] {
        assert!(
            matches!(each(&op(to.clone()), name, &b), Err(Error::User(_))),
            "{name}"
        );
    }
}

fn json_of(out: engine::pdf::Out) -> serde_json::Value {
    serde_json::from_str(&out.text.unwrap()).unwrap()
}

#[test]
fn forms_are_read_filled_and_built() {
    // The fixture's three fields, with their boxes on page 1.
    let b = read("forms.pdf");
    let m = json_of(each(&op(serde_json::json!({"op": "describe"})), "forms.pdf", &b).unwrap());
    let f = m["fields"].as_array().unwrap();
    let get = |n: &str| {
        f.iter()
            .find(|x| x["name"] == n)
            .unwrap_or_else(|| panic!("{n} in {m}"))
    };
    assert_eq!(get("full_name")["kind"], "text");
    assert_eq!(get("full_name")["value"], "Asha Rao");
    assert_eq!(get("agree")["kind"], "check");
    assert_eq!(get("agree")["widgets"][0]["on"], "Yes");
    assert_eq!(
        get("city")["options"],
        serde_json::json!(["Pune", "Delhi", "Chennai"])
    );
    let r = get("full_name")["widgets"][0]["rect"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_f64().unwrap())
        .collect::<Vec<_>>();
    let (pw, ph) = (
        m["pages"][0]["w"].as_f64().unwrap(),
        m["pages"][0]["h"].as_f64().unwrap(),
    );
    assert!(
        r[0] >= 0.0 && r[1] >= 0.0 && r[0] + r[2] <= pw && r[1] + r[3] <= ph && r[2] > 10.0,
        "{r:?}"
    );
    // Filled and flattened: the values are page text in both readers.
    let fill = serde_json::json!({"op": "fill", "flatten": true, "values": {"full_name": "Ravi Kumar", "agree": "no", "City": "Delhi", "nope": "x"}});
    let out = each(&op(fill), "forms.pdf", &b).unwrap();
    assert!(
        out.text
            .as_ref()
            .unwrap()
            .contains("3 fields filled and flattened. Not found: nope."),
        "{:?}",
        out.text
    );
    let t = reopen(&out.files[0].1, 1, "fill")[0].clone();
    assert!(
        t.contains("Ravi Kumar") && t.contains("Delhi") && !t.contains("Asha Rao"),
        "{t}"
    );
    // Kept as a form: the new values read back as the fields' values.
    let kept = one(
        &op(serde_json::json!({"op": "fill", "values": {"full_name": "Zoë Café", "agree": "yes"}})),
        "forms.pdf",
        &b,
    );
    let m = json_of(each(&op(serde_json::json!({"op": "describe"})), "x.pdf", &kept).unwrap());
    let f = m["fields"].as_array().unwrap();
    assert_eq!(
        f.iter().find(|x| x["name"] == "full_name").unwrap()["value"],
        "Zoë Café"
    );
    assert_eq!(
        f.iter().find(|x| x["name"] == "agree").unwrap()["value"],
        "Yes"
    );

    // A form built on a plain page (the turned one too), then filled.
    for (name, page) in [("one-page.pdf", 1), ("mixed-sizes.pdf", 4)] {
        let b = read(name);
        let add = serde_json::json!({"op": "addFields", "fields": [
            {"page": page, "kind": "text", "name": "Name", "rect": [40, 40, 200, 24]},
            {"page": page, "kind": "check", "name": "Paid", "rect": [40, 80, 16, 16]},
            {"page": page, "kind": "choice", "name": "Plan", "rect": [40, 110, 120, 22], "options": ["Basic", "Pro"]},
            {"page": page, "kind": "multiline", "name": "Name", "rect": [40, 140, 200, 60]}]});
        let form = one(&op(add), name, &b);
        let m = json_of(each(&op(serde_json::json!({"op": "describe"})), name, &form).unwrap());
        let names: Vec<&str> = m["fields"]
            .as_array()
            .unwrap()
            .iter()
            .map(|f| f["name"].as_str().unwrap())
            .collect();
        assert_eq!(names, ["Name", "Paid", "Plan", "Name_2"], "{name}");
        // The box comes back where it was drawn, as seen.
        let r = m["fields"][0]["widgets"][0]["rect"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_f64().unwrap().round())
            .collect::<Vec<_>>();
        assert_eq!(r, [40.0, 40.0, 200.0, 24.0], "{name}");
        let filled = one(
            &op(
                serde_json::json!({"op": "fill", "flatten": true, "values": {"Name": "Meera", "Paid": "yes", "Plan": "Pro", "Name_2": "Two\nlines"}}),
            ),
            name,
            &form,
        );
        let t = reopen(&filled, texts(&b, "").unwrap().len(), name)[page - 1].clone();
        assert!(
            t.contains("Meera") && t.contains("Pro") && t.contains("lines"),
            "{name}: {t}"
        );
    }
    assert!(matches!(
        each(
            &op(serde_json::json!({"op": "fill", "values": {"a": "b"}})),
            "one-page.pdf",
            &read("one-page.pdf")
        ),
        Err(Error::User(_))
    ));
}

#[test]
fn drawing_arranging_finding_and_mail_merge() {
    let pic = base64_of(
        &std::fs::read(
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/images/alpha.png"),
        )
        .unwrap(),
    );
    let items = |page: usize| {
        serde_json::json!([
            {"page": page, "kind": "text", "x": 50, "y": 50, "text": "Signed by Asha", "size": 14, "color": "#1a3cff"},
            {"page": page, "kind": "rect", "x": 40, "y": 40, "w": 150, "h": 30},
            {"page": page, "kind": "ellipse", "x": 40, "y": 90, "w": 60, "h": 30, "fill": "#ffeeaa"},
            {"page": page, "kind": "arrow", "points": [[[40, 140], [140, 160]]]},
            {"page": page, "kind": "ink", "points": [[[40, 180], [60, 190], [80, 185]], [[90, 180]]]},
            {"page": page, "kind": "highlight", "x": 40, "y": 200, "w": 100, "h": 14},
            {"page": page, "kind": "strike", "x": 40, "y": 220, "w": 100, "h": 14},
            {"page": page, "kind": "whiteout", "x": 40, "y": 240, "w": 50, "h": 10},
            {"page": page, "kind": "note", "x": 200, "y": 40, "w": 20, "h": 20, "text": "Check this"},
            {"page": page, "kind": "image", "x": 40, "y": 260, "w": 40, "h": 40, "data": pic}
        ])
    };
    for (name, page) in [("one-page.pdf", 1), ("mixed-sizes.pdf", 4)] {
        let b = read(name);
        let n = texts(&b, "").unwrap().len();
        let flat = one(
            &op(serde_json::json!({"op": "draw", "items": items(page)})),
            name,
            &b,
        );
        assert!(
            reopen(&flat, n, name)[page - 1].contains("Signed by Asha"),
            "{name}"
        );
        let ann = one(
            &op(serde_json::json!({"op": "draw", "annots": true, "items": items(page)})),
            name,
            &b,
        );
        let d = lopdf::Document::load_mem(&ann).unwrap();
        let pid = *d.get_pages().get(&(page as u32)).unwrap();
        let kinds: Vec<String> = d
            .get_dictionary(pid)
            .unwrap()
            .get(b"Annots")
            .unwrap()
            .as_array()
            .unwrap()
            .iter()
            .map(|r| {
                String::from_utf8_lossy(
                    d.get_dictionary(r.as_reference().unwrap())
                        .unwrap()
                        .get(b"Subtype")
                        .unwrap()
                        .as_name()
                        .unwrap(),
                )
                .into_owned()
            })
            .collect();
        assert_eq!(
            kinds,
            [
                "FreeText",
                "Square",
                "Circle",
                "Line",
                "Ink",
                "Highlight",
                "StrikeOut",
                "Square",
                "Text",
                "Stamp"
            ],
            "{name}"
        );
        reopen(&ann, n, name);
        // Drawn marks show when the page is drawn: the ink is dark on white, the highlight is yellow.
        let img = render(&flat, "", page - 1, 600).unwrap();
        let m = json_of(each(&op(serde_json::json!({"op": "describe"})), name, &flat).unwrap());
        let (w, h) = (
            m["pages"][page - 1]["w"].as_f64().unwrap() as f32,
            m["pages"][page - 1]["h"].as_f64().unwrap() as f32,
        );
        let px = |x: f32, y: f32| {
            *img.get_pixel(
                (x / w * img.width() as f32) as u32,
                (y / h * img.height() as f32) as u32,
            )
        };
        let y = px(90.0, 207.0);
        assert!(
            y[0] > 200 && y[1] > 150 && y[2] < 120,
            "{name}: highlight {y:?}"
        );
    }
    // Arrange: 3, 1, a blank page, 2 turned.
    let b = read("bookmarks.pdf");
    let out = one(
        &op(
            serde_json::json!({"op": "arrange", "pages": [{"page": 3}, {"page": 1}, {"page": 0}, {"page": 2, "turn": 90}]}),
        ),
        "b.pdf",
        &b,
    );
    let t = reopen(&out, 4, "arrange");
    assert!(
        t[0].contains("page 3")
            && t[1].contains("page 1")
            && t[2].trim().is_empty()
            && t[3].contains("page 2"),
        "{t:?}"
    );
    let d = lopdf::Document::load_mem(&out).unwrap();
    assert_eq!(
        d.get_dictionary(*d.get_pages().get(&4).unwrap())
            .unwrap()
            .get(b"Rotate")
            .unwrap()
            .as_i64()
            .unwrap(),
        90
    );
    // Find: every page has "Chapter page", once.
    let hits = json_of(
        each(
            &op(serde_json::json!({"op": "find", "query": "chapter PAGE 4"})),
            "b.pdf",
            &b,
        )
        .unwrap(),
    );
    assert_eq!(hits["hits"].as_array().unwrap().len(), 1, "{hits}");
    assert_eq!(hits["hits"][0]["page"], 4);
    // Mail merge: a form with Name and City, two rows; one file each, named by Name, and one merged file.
    let form = one(
        &op(serde_json::json!({"op": "addFields", "fields": [
        {"page": 1, "kind": "text", "name": "Name", "rect": [40, 40, 200, 24]},
        {"page": 1, "kind": "text", "name": "City", "rect": [40, 80, 200, 24]}]})),
        "one-page.pdf",
        &read("one-page.pdf"),
    );
    let csv = b"Name,City,Extra\nAsha Rao,Pune,1\n\"Ravi, Jr\",Delhi,2\n".to_vec();
    let files = || {
        vec![
            ("letter.pdf".to_string(), form.clone()),
            ("people.csv".to_string(), csv.clone()),
        ]
    };
    let out = combine(
        &op(serde_json::json!({"op": "mailMerge", "name": "Name"})),
        files(),
        |_| {},
    )
    .unwrap();
    let names: Vec<&str> = out.files.iter().map(|f| f.0.as_str()).collect();
    assert_eq!(names, ["Asha Rao.pdf", "Ravi- Jr.pdf"]);
    assert!(reopen(&out.files[1].1, 1, "merge")[0].contains("Delhi"));
    assert!(
        out.text
            .unwrap()
            .contains("Columns with no matching field: Extra.")
    );
    let one_file = combine(
        &op(serde_json::json!({"op": "mailMerge", "oneFile": true})),
        files(),
        |_| {},
    )
    .unwrap();
    assert_eq!(one_file.files.len(), 1);
    let t = reopen(&one_file.files[0].1, 2, "merged");
    assert!(
        t[0].contains("Asha Rao") && t[1].contains("Ravi, Jr"),
        "{t:?}"
    );
    let bad = combine(
        &op(serde_json::json!({"op": "mailMerge"})),
        vec![
            ("a.pdf".into(), read("one-page.pdf")),
            ("p.csv".into(), csv.clone()),
        ],
        |_| {},
    );
    assert!(matches!(bad, Err(Error::User(_))));
}

fn base64_of(b: &[u8]) -> String {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.encode(b)
}

#[test]
fn epub_reads_as_clean_chapters() {
    let b = std::fs::read(
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/docs/book.epub"),
    )
    .unwrap();
    let out = each(&op(serde_json::json!({"op": "book"})), "book.epub", &b).unwrap();
    assert!(out.files.is_empty());
    let v: serde_json::Value = serde_json::from_str(out.text.as_deref().unwrap()).unwrap();
    assert_eq!(v["title"], "The Small Book");
    let ch = v["chapters"].as_array().unwrap();
    // The linear="no" extra is left out; chapters keep their order and titles.
    let titles: Vec<_> = ch.iter().map(|c| c["title"].as_str().unwrap()).collect();
    assert_eq!(titles, ["Chapter One", "Chapter Two"]);
    let one = ch[0]["html"].as_str().unwrap();
    assert!(one.contains("<p>It was a quiet morning.</p>"), "{one}");
    assert!(
        one.contains("<img src=\"data:image/jpeg;base64,/9j/"),
        "picture inlined"
    );
    let two = ch[1]["html"].as_str().unwrap();
    assert!(two.contains("The end came soon after."), "{two}");
    assert!(two.contains("<td colspan=\"2\">Wide</td>"), "{two}");
    for bad in ["script", "steal", "onclick", "href", "style"] {
        assert!(!two.contains(bad), "{bad} left in: {two}");
    }
    assert!(
        each(
            &op(serde_json::json!({"op": "book"})),
            "x.epub",
            b"not a zip"
        )
        .is_err()
    );
}

#[test]
fn greek_cyrillic_and_maths_read_back() {
    // The PDF font carries Greek, Cyrillic, Vietnamese and the common maths signs, not only Latin.
    let words = "Ωμέγα αβγ Жук привет Tiếng Việt x² ≤ y ≠ ∞ √2 ∑ → ∂";
    let pdf = one(
        &op(serde_json::json!({"op": "toPdf", "from": "txt"})),
        "w.txt",
        words.as_bytes(),
    );
    let t = reopen(&pdf, 1, "maths").join(" ");
    for w in words.split(' ') {
        assert!(t.contains(w), "{w} missing from {t}");
    }
    let marked = one(
        &op(
            serde_json::json!({"op": "stamp", "marks": [{"text": "Черновик Σχέδιο", "at": "c", "size": 30}]}),
        ),
        "one-page.pdf",
        &read("one-page.pdf"),
    );
    let t = reopen(&marked, 1, "stamp").join(" ");
    assert!(t.contains("Черновик") && t.contains("Σχέδιο"), "{t}");
}
