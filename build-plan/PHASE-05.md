# Phase 5 · Images

**Goal:** the complete image toolset on the Rust engine. It must be fast on a mid-range phone and never run out of memory on a 100 MP photo.

**Tools:** 131, listed in `tools/phase-05.json`: Images 127 and Social image sizes 4. This includes the studios Photo Editor, Screenshot Studio, Collage Maker and Screenshot Annotator, which are built as studios inside this phase.
**Depends on:** phase 2 (image-compressor pipeline) · **Size:** 8–10 sessions

## Prompt

```
Start (or continue) phase 5 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-05.md and context/LOG.md, then open context/TOOLS.md at "Phase 5". Build the engine step first if it is not done, then the next batch of ~15 tools. Every output must re-decode in tests. Update context/LOG.md at the end of the session.
```

## Step 0: the image engine (`crates/engine/image`)

- **Decode:**
  - JPEG via `zune-jpeg`, PNG via `png`, WebP via `webp`, GIF via `gif`, TIFF via `tiff`, BMP and ICO via `image`.
  - **HEIC/HEIF and AVIF decode on Android go through the Kotlin plugin**, using `ImageDecoder` (API 28+ for HEIF, 31+ for AVIF). It returns an RGBA buffer through shared memory, or a temp PNG. On older Android the tool says which version it needs. This adds 0 MB, versus about 2 MB for libheif.
- **Encode:** `mozjpeg` (JPG), `webp` (lossy and lossless), `oxipng` (PNG), `ravif` (AVIF). Measure the `ravif` size cost; if it is over 2 MB, ask the user.
- **Resize:** `fast_image_resize` (SIMD; NEON on arm64). Basic operations: crop, rotate, flip, pad, colour ops (`imageproc` only where needed).
- **Big images:**
  - Decode downscaled for previews (JPEG DCT scaling).
  - Above 40 MP, work in tiles or strips.
  - The 256 MB cap is enforced by a guard that refuses with a clear message instead of crashing.
- **EXIF** via `kamadak-exif`: orientation applied on load; view, strip and edit (dates, GPS off).
- **Batch:** every file tool accepts many files, runs in parallel up to `min(cores-1, 4)`, and shows per-file status.

## Batch order

1. **Converters:** JPG/PNG/WebP/AVIF/HEIC/TIFF/ICO/BMP/GIF/SVG-to-PNG (`resvg`).
2. **Size and shape:** resize, batch resize, crop, crop to ratio, circle crop, rotate/flip, DPI change, compress to target size (binary search on quality, plus a stated tolerance), exam photo and signature resizer (presets with their sources), passport/ID photo sheets, print layouts.
3. **Metadata and privacy:** EXIF viewer, remover and date editor, remove metadata, batch EXIF date.
4. **Edits:** watermark (text/image, batch), colour adjust, filters, LUT (.cube), denoise, auto enhance, colour replace, perspective fix, pixel art, histogram, colour extractor.
5. **Layout and social:** collage, Instagram grid splitter, panorama carousel, seamless tile, photo mosaic, social sizes (Instagram post/story, X post/header, LinkedIn, YouTube thumbnail/banner) with safe-area overlays.
6. **Other tools:** image to SVG (trace), GIF frame extractor, signature extractor, images ↔ PDF hand-offs (Images to PDF is built in phase 6; Send to must already list it as "coming in phase 6" only in dev builds).
7. **Studios:** Photo Editor (non-destructive stack: crop, adjust, filters, text, undo/redo, export), Screenshot Studio/Annotator (arrows, numbered steps, blur/pixelate, text), Collage Maker. They use a canvas preview in the webview at preview resolution, and Rust renders the final full resolution from the edit stack.

## Tests

- **Golden fixtures** in `fixtures/images/`: 1×1, 16k-wide strip, CMYK JPEG, progressive JPEG, 16-bit PNG, alpha PNG, animated GIF, every EXIF orientation 1–8, HEIC sample, corrupt file, a 0-byte file and a `.txt` renamed to `.jpg`.
- **Every output is re-decoded:** dimensions are exact, and the format magic bytes are correct.
- **Visual checks:** SSIM ≥ 0.95 against the reference for lossless-intent operations (rotate, crop, convert to PNG).
- **Stress:** one 108 MP JPEG compress, plus 200 photos in one batch, on the real phone. Report time and peak memory (`adb shell dumpsys meminfo`).

## Gate (adds to 00-RULES §7)

- [ ] All 131 are ticked. Fuzz uses random bytes and truncated files: never a crash, always an inline error.
- [ ] APK growth from this phase is reported. The total is still ≤ 32 MB.
- [ ] Batch of 20 × 12 MP converted to WebP in under 10 s on the real phone.
