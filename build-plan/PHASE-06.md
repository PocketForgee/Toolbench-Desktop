# Phase 6 · PDF and documents

**Goal:** a complete PDF toolset that handles real-world files: scanned, encrypted, broken, 500 pages. It also covers the business document generators that output PDF.

**Tools:** 97, listed in `tools/phase-06.json`:
- **PDF, 83.** Includes the studios PDF Editor and PDF Studio, plus Sign PDF, Form Filler and Form Builder.
- **Business document generators, 14.** Invoice, receipt, quote, bill, salary slip, rent receipt, offer and experience letters, delivery challan, GST invoice, packing slip, certificates, labels, price tags, envelopes.

**Depends on:** phase 5 (images into and out of PDF) · **Size:** 8–10 sessions

## Prompt

```
Start (or continue) phase 6 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-06.md and context/LOG.md, then open context/TOOLS.md at "Phase 6". Build the PDF engine step first if not done, then the next ~15 tools. Every output PDF must re-open in PDFium and in a second parser. Update context/LOG.md at the end of the session.
```

## Step 0: the PDF engine (`crates/engine/pdf`)

- **PDFium:** `pdfium-render` + prebuilt `libpdfium.so` for arm64-v8a and x86_64 (pdfium-binaries, pinned version, checksum in context/LOG.md), loaded at runtime. Used for render, text, forms and annotations.
- **lopdf:** structure edits: merge, split, reorder, rotate, delete/insert pages, bookmarks, metadata, attachments, overlay.
- **qpdf:** encrypt/decrypt, repair and linearize. Build it for the NDK with CMake; spike it first.
  - If the NDK build takes more than a day, **stop and ask the user**. The fallback is lopdf decryption plus PDFium save for repair, without AES-256 encryption.
- **Rendering for previews and thumbnails** is lazy, page by page, in a virtualized list, cached at preview DPI.
- **Large files:** pages stream. Merging 20 × 100-page PDFs must not hold them all in memory.

## Batch order

1. **Page operations:** merge, split (by range, every N, bookmarks, size), extract, delete, reorder, duplicate, rotate, crop, resize pages, margins, odd/even, insert blank or from another PDF.
2. **Conversions out:** PDF → JPG/PNG/WebP, text, HTML, Markdown, Word (`docx-rs`, text plus images, layout approximate: say so), Excel tables, PowerPoint (images per page), contact sheet.
3. **Conversions in:** images → PDF (the prototype flow: A4 or fit to photo, reorder), text/Markdown/HTML → PDF, Word/Excel/PowerPoint → PDF (layout through our own renderer: state limits plainly), EPUB ↔ PDF, document scanner (camera → crop → perspective → PDF, via the plugin's camera intent).
4. **Security and repair:** encrypt, unlock (with the password the user provides; never cracking), remove restrictions where allowed, repair, grayscale, compress (re-encode images at the chosen quality, plus object streams), flatten, remove annotations, dark mode (invert).
5. **Marks and forms:** watermark, page numbers, date stamp, letterhead overlay, sign (draw or type, placed and sized, stored locally), form filler (AcroForm), form builder, highlights export, link extractor, search across PDFs, mail merge (CSV → PDFs).
6. **Business generators:**
   - One shared document engine: templates in HTML, then our own PDF writer (PDFium or lopdf) with embedded Inter. Every number is in decimal maths.
   - GST invoice: CGST/SGST/IGST split, HSN, amount in words (Indian system). Tested against worked examples.
7. **Studios:** PDF Editor (annotate, text boxes, shapes, images, page thumbnails, undo/redo), PDF Studio (organise pages by dragging thumbnails), and PDF Viewer (fast, search, night mode).

## Tests

- **Fixtures** in `fixtures/pdf/`:
  - 1-page, 500-page, scanned, encrypted (RC4 and AES-256), with forms, with annotations, with bookmarks;
  - PDF/A, broken xref, linearized, landscape mixed, CJK text, RTL text;
  - 0-byte and fake (renamed `.txt`).
- **Every output re-opens in PDFium and in `lopdf`.** Page count, page sizes and text are checked where the operation should keep them.
- **Encryption:** encrypt → decrypt round trip; a wrong password gives a clear error.

## Gate (adds to 00-RULES §7)

- [ ] All 97 are ticked, and all fixtures pass for every tool that accepts PDFs.
- [ ] A 500-page PDF opens to first page in under 1 s and scrolls smoothly on the real phone.
- [ ] Merging 20 PDFs (2,000 pages) completes without exceeding the memory cap.
