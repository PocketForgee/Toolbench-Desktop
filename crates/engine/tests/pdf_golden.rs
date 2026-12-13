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
